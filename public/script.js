document.addEventListener('DOMContentLoaded', () => {
    const contactInput = document.getElementById('contactInput');
    const contactList = document.getElementById('contactList');
    const scheduleForm = document.getElementById('scheduleForm');
    const feedback = document.getElementById('feedback');
    const statusPanel = document.getElementById('statusPanel');
    const mainForm = document.getElementById('mainForm');
    
    // Set default date to today, time slightly ahead
    const now = new Date();
    document.getElementById('scheduleDate').valueAsDate = now;
    now.setMinutes(now.getMinutes() + 5);
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    document.getElementById('scheduleTime').value = `${hours}:${minutes}`;

    // Polling function to wait for WhatsApp client to be ready and fetch contacts
    async function initContacts() {
        try {
            const response = await fetch('/api/contacts');
            if (response.status === 503) {
                // Not ready, keep polling
                statusPanel.innerHTML = '<p>Waiting for WhatsApp Authentication... Please check your server terminal for the QR Code.</p>';
                setTimeout(initContacts, 3000);
                return;
            }
            if (!response.ok) throw new Error('Failed to fetch contacts');
            
            const contacts = await response.json();
            
            window.contactMap = {}; // store mapping of name to id
            
            contactList.innerHTML = '';
            contactInput.placeholder = "Select contact...";
            contacts.forEach(contact => {
                const displayName = contact.name + (contact.number ? ` (${contact.number})` : '');
                window.contactMap[displayName] = contact.id;
                
                const option = document.createElement('option');
                option.value = displayName;
                contactList.appendChild(option);
            });
            
            statusPanel.style.display = 'none';
            mainForm.style.display = 'block';

        } catch (error) {
            statusPanel.innerHTML = '<p style="color: var(--color-crimson)">Error connecting to server. Is it running?</p>';
            setTimeout(initContacts, 5000);
        }
    }

    // Start polling
    initContacts();

    scheduleForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const selectedName = contactInput.value;
        const contactId = window.contactMap[selectedName];
        
        if (!contactId) {
            feedback.className = 'feedback error';
            feedback.textContent = 'Please select a valid contact from the list.';
            feedback.style.display = 'block';
            return;
        }
        
        const message = document.getElementById('messageText').value;
        const dateStr = document.getElementById('scheduleDate').value;
        const timeStr = document.getElementById('scheduleTime').value;
        
        const scheduledDate = new Date(`${dateStr}T${timeStr}`);
        
        const submitBtn = document.getElementById('submitBtn');
        const originalText = submitBtn.textContent;
        submitBtn.textContent = 'Scheduling...';
        submitBtn.disabled = true;
        
        try {
            const response = await fetch('/api/schedule', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    contactId,
                    message,
                    date: scheduledDate.toISOString()
                })
            });
            
            const data = await response.json();
            
            if (response.ok) {
                feedback.className = 'feedback success';
                feedback.textContent = `Scheduled Successfully for ${new Date(data.scheduledTime).toLocaleString()}`;
                scheduleForm.reset();
                // set defaults again
                document.getElementById('scheduleDate').valueAsDate = new Date();
            } else {
                feedback.className = 'feedback error';
                feedback.textContent = data.error || 'Failed to schedule message.';
            }
        } catch (error) {
            feedback.className = 'feedback error';
            feedback.textContent = 'Network error. Please try again.';
        } finally {
            submitBtn.textContent = originalText;
            submitBtn.disabled = false;
        }
    });
});
