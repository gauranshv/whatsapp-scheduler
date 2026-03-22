const express = require('express');
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const schedule = require('node-schedule');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Basic Auth Middleware
const basicAuth = (req, res, next) => {
    const authHeader = req.headers.authorization || '';
    const b64auth = authHeader.split(' ')[1] || '';
    const [login, password] = Buffer.from(b64auth, 'base64').toString().split(':');
    
    if (login === 'gauranshv' && password === 'playground') {
        return next();
    }
    
    res.set('WWW-Authenticate', 'Basic realm="401"');
    res.status(401).send('Authentication required.');
};

app.use(basicAuth);
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// Initialize WhatsApp client
let isClientReady = false;

// Determine Chrome executable path based on OS 
// Local macOS development path: /Applications/Google Chrome.app/Contents/MacOS/Google Chrome
// Droplet linux path: typically works without executablePath or needs /usr/bin/google-chrome-stable
const executablePath = fs.existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome') 
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : undefined; // Rely on system chrome if on droplet

const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
        executablePath: executablePath,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    }
});

client.on('qr', (qr) => {
    console.log('Scan the QR code below to authenticate with WhatsApp:');
    qrcode.generate(qr, { small: true });
});

client.on('ready', () => {
    console.log('WhatsApp Client is ready!');
    isClientReady = true;
});

client.on('disconnected', (reason) => {
    console.log('WhatsApp Client was disconnected:', reason);
    isClientReady = false;
});

client.initialize();

// API Endpoints

// Get Contacts
app.get('/api/contacts', async (req, res) => {
    if (!isClientReady) {
        return res.status(503).json({ error: 'WhatsApp client is not ready yet. Please ensure you have scanned the QR code.' });
    }
    
    try {
        const contacts = await client.getContacts();
        // Filter out groups and only get actual WA contacts
        const waContacts = contacts
            .filter(c => c.isWAContact && !c.isGroup)
            .map(c => ({
                id: c.id._serialized, // This is the ID format needed to send messages
                number: c.number,
                name: c.name || c.pushname || c.shortName || 'Unknown Contact'
            }))
            .sort((a, b) => a.name.localeCompare(b.name));
            
        res.json(waContacts);
    } catch (error) {
        console.error('Failed to get contacts:', error);
        res.status(500).json({ error: 'Failed to fetch contacts' });
    }
});

// Schedule Message
app.post('/api/schedule', (req, res) => {
    const { contactId, message, date } = req.body;
    
    if (!contactId || !message || !date) {
        return res.status(400).json({ error: 'Missing required fields (contactId, message, date)' });
    }

    const scheduledDate = new Date(date);
    
    if (isNaN(scheduledDate.getTime())) {
        return res.status(400).json({ error: 'Invalid date format' });
    }
    
    if (scheduledDate < new Date()) {
        return res.status(400).json({ error: 'Scheduled date must be in the future' });
    }

    // Create the job
    schedule.scheduleJob(scheduledDate, async () => {
        try {
            if (isClientReady) {
                console.log(`Sending scheduled message to ${contactId}...`);
                const chat = await client.getChatById(contactId);
                
                // Simulate typing indicator
                await chat.sendStateTyping();
                
                // Wait for 2 to 5 seconds to make typing look natural
                const typingDuration = Math.floor(Math.random() * 3000) + 2000;
                await new Promise(resolve => setTimeout(resolve, typingDuration));
                
                // Send the actual message
                await chat.sendMessage(message);
                
                // Clear typing state
                await chat.clearState();
                console.log('Message sent successfully!');
            } else {
                console.error(`Client not ready! Scheduled message to ${contactId} failed.`);
            }
        } catch (error) {
            console.error('Failed to send scheduled message:', error);
        }
    });

    console.log(`Job scheduled for ${scheduledDate.toISOString()} to ${contactId}`);
    res.json({ success: true, message: 'Message scheduled successfully!', scheduledTime: scheduledDate.toISOString() });
});

// Start Server
app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
