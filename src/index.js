require('dotenv').config();
const { Client, GatewayIntentBits, Partials, Collection } = require('discord.js');
const { loadCommands } = require('./handlers/commandHandler');
const { loadEvents } = require('./handlers/eventHandler');
const { initMailer } = require('./utils/email');

if (!process.env.DISCORD_TOKEN) {
  console.error('ERROR: DISCORD_TOKEN is required. Copy .env.example to .env and fill in your values.');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages
  ],
  partials: [Partials.Channel, Partials.Message]
});

client.commands = new Collection();

loadCommands(client);
loadEvents(client);
initMailer();

client.login(process.env.DISCORD_TOKEN).then(() => {
  console.log('[Nexus] Bot logged in successfully');
}).catch(err => {
  console.error('[Nexus] Login failed:', err.message);
  process.exit(1);
});

process.on('unhandledRejection', (err) => {
  console.error('[Unhandled Rejection]', err);
});

process.on('uncaughtException', (err) => {
  console.error('[Uncaught Exception]', err);
});
