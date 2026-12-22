const { EmbedBuilder } = require('discord.js');
const { Guild } = require('../database/models');
const { COLORS } = require('./embeds');

const EVENT_COLORS = {
  created: COLORS.success,
  claimed: COLORS.info,
  unclaimed: COLORS.warning,
  closed: COLORS.danger,
  reopened: COLORS.success,
  deleted: 0x6B7280,
  priority: COLORS.warning,
  note: COLORS.dark,
  transferred: COLORS.info,
  renamed: COLORS.dark,
  user_added: COLORS.info,
  user_removed: COLORS.warning
};

const EVENT_TITLES = {
  created: '🎫 Ticket Created',
  claimed: '✋ Ticket Claimed',
  unclaimed: '🔓 Ticket Unclaimed',
  closed: '🔒 Ticket Closed',
  reopened: '🔓 Ticket Reopened',
  deleted: '🗑️ Ticket Deleted',
  priority: '⚡ Priority Changed',
  note: '📝 Staff Note Added',
  transferred: '🔀 Ticket Transferred',
  renamed: '✏️ Ticket Renamed',
  user_added: '➕ User Added',
  user_removed: '➖ User Removed'
};

function getEnabledEvents(guildConfig) {
  if (!guildConfig || guildConfig.webhook_enabled === 0) return [];
  try {
    return JSON.parse(guildConfig.webhook_events || '[]');
  } catch {
    return ['created', 'claimed', 'closed', 'reopened', 'deleted', 'priority'];
  }
}

/**
 * Send a ticket alert to the configured Discord webhook.
 * @param {string} guildId
 * @param {string} event - Event key (created, claimed, closed, ...)
 * @param {object} payload
 * @param {object} payload.ticket - Ticket row
 * @param {string} [payload.actorId]
 * @param {string} [payload.details]
 * @param {string} [payload.channelId]
 * @param {string} [payload.channelName]
 * @param {string} [payload.guildName]
 * @param {object} [payload.extra] - Additional embed fields { name, value, inline }[]
 */
async function sendWebhookAlert(guildId, event, payload = {}) {
  const config = Guild.get(guildId);
  if (!config || !config.webhook_url || config.webhook_enabled === 0) return false;

  const enabled = getEnabledEvents(config);
  if (!enabled.includes(event)) return false;

  const { ticket, actorId, details, channelId, channelName, guildName, extra = [] } = payload;

  const embed = new EmbedBuilder()
    .setColor(EVENT_COLORS[event] || COLORS.nexus)
    .setTitle(EVENT_TITLES[event] || `Ticket Event: ${event}`)
    .setFooter({ text: 'Nexus Ticket Alerts' })
    .setTimestamp();

  if (ticket) {
    embed.addFields(
      { name: 'Ticket', value: `#${ticket.id}`, inline: true },
      { name: 'Status', value: ticket.status || '—', inline: true },
      { name: 'Priority', value: ticket.priority || 'Medium', inline: true }
    );
    if (ticket.user_id) {
      embed.addFields({ name: 'Opened By', value: `<@${ticket.user_id}> (\`${ticket.user_id}\`)`, inline: true });
    }
    if (ticket.subject) {
      embed.addFields({ name: 'Subject', value: ticket.subject.slice(0, 256), inline: false });
    }
    if (ticket.order_details || ticket.order_price) {
      embed.addFields({
        name: 'Order',
        value: `${ticket.order_details || 'Item'}${ticket.order_price ? ` — **${ticket.order_price}**` : ''}`.slice(0, 1024),
        inline: false
      });
    }
    if (ticket.claimed_by) {
      embed.addFields({ name: 'Claimed By', value: `<@${ticket.claimed_by}>`, inline: true });
    }
  }

  if (channelId || channelName) {
    embed.addFields({
      name: 'Channel',
      value: channelId ? `<#${channelId}>${channelName ? ` (\`${channelName}\`)` : ''}` : channelName,
      inline: true
    });
  }

  if (actorId) {
    embed.addFields({ name: 'Actor', value: `<@${actorId}>`, inline: true });
  }

  if (details) {
    embed.addFields({ name: 'Details', value: String(details).slice(0, 1024), inline: false });
  }

  for (const field of extra) {
    if (field?.name && field?.value) {
      embed.addFields({ name: field.name, value: String(field.value).slice(0, 1024), inline: !!field.inline });
    }
  }

  if (guildName) {
    embed.setAuthor({ name: guildName });
  }

  try {
    const res = await fetch(config.webhook_url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'Nexus Alerts',
        avatar_url: 'https://cdn.discordapp.com/embed/avatars/1.png',
        embeds: [embed.toJSON()]
      })
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      console.error(`[Webhook] Failed (${res.status}):`, text.slice(0, 200));
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Webhook] Error sending alert:', err.message);
    return false;
  }
}

/**
 * Validate a Discord webhook URL format.
 */
function isValidWebhookUrl(url) {
  if (!url || typeof url !== 'string') return false;
  return /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[\w-]+$/i.test(url.trim());
}

module.exports = {
  sendWebhookAlert,
  isValidWebhookUrl,
  getEnabledEvents,
  EVENT_TITLES
};
