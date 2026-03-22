#!/bin/bash
set -e

DROPLET_IP="139.59.9.1"
SSH_USER="root"
PROJECT_DIR="/Users/gauranshvaishnavsanjay/Projects/whatsapp-scheduler"
REMOTE_DIR="~/whatsapp-scheduler"

echo "Deploying to $DROPLET_IP..."

echo "1. Creating remote directory..."
ssh -o StrictHostKeyChecking=accept-new $SSH_USER@$DROPLET_IP "mkdir -p $REMOTE_DIR"

echo "2. Syncing files..."
rsync -avz --exclude 'node_modules' --exclude '.git' --exclude 'deploy.sh' $PROJECT_DIR/ $SSH_USER@$DROPLET_IP:$REMOTE_DIR/

echo "3. Running remote setup..."
ssh -o StrictHostKeyChecking=accept-new $SSH_USER@$DROPLET_IP << 'EOF'
  set -e
  cd ~/whatsapp-scheduler
  
  echo "Installing Node.js if missing..."
  if ! command -v node >/dev/null 2>&1; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
    apt-get install -y nodejs
  fi
  
  echo "Updating and installing Puppeteer Linux dependencies..."
  apt-get update
  apt-get install -y libnss3 libatk-bridge2.0-0 libx11-xcb1 libxcomposite1 \
      libxcursor1 libxdamage1 libxi6 libxtst6 libcups2 libxss1 libxrandr2 \
      libasound2 libatk1.0-0 libgtk-3-0 libgbm1
  
  echo "Installing PM2 globally..."
  npm install -g pm2
  
  echo "Installing dependencies..."
  npm install
  
  echo "Restarting application with PM2..."
  pm2 delete whatsapp-scheduler 2>/dev/null || true
  pm2 start server.js --name whatsapp-scheduler
  pm2 save
  
  echo "Deployment successful!"
  echo "To log in to WhatsApp, run: pm2 logs whatsapp-scheduler --lines 50"
EOF
