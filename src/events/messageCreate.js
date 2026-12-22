const { Ticket, StaffActivity, AutoMod, Customer } = require('../database/models');
const { isStaff } = require('../utils/permissions');

const spamMap = new Map();

module.exports = {
  name: 'messageCreate',
  async execute(message, client) {
    if (message.author.bot || !message.guild) return;

    const ticket = Ticket.getByChannel(message.channel.id);
    if (ticket && ticket.status !== 'closed' && ticket.status !== 'deleted') {
      if (!ticket.first_response_at && isStaff(message.member, message.guild.id) && message.author.id !== ticket.user_id) {
        Ticket.update(ticket.id, { first_response_at: new Date().toISOString() });
        StaffActivity.log(ticket.guild_id, message.author.id, 'respond', ticket.id);
      } else if (isStaff(message.member, message.guild.id) && message.author.id !== ticket.user_id) {
        StaffActivity.log(ticket.guild_id, message.author.id, 'respond', ticket.id);
      }
    }

    const automod = AutoMod.get(message.guild.id);
    if (!automod) return;
    if (isStaff(message.member, message.guild.id)) return;

    let ignoredChannels = [], ignoredRoles = [];
    try { ignoredChannels = JSON.parse(automod.ignored_channels || '[]'); } catch {}
    try { ignoredRoles = JSON.parse(automod.ignored_roles || '[]'); } catch {}
    if (ignoredChannels.includes(message.channel.id)) return;
    if (message.member.roles.cache.some(r => ignoredRoles.includes(r.id))) return;

    if (automod.anti_invite) {
      const inviteRegex = /(discord\.gg|discord\.com\/invite|discordapp\.com\/invite)\/[a-zA-Z0-9]+/i;
      if (inviteRegex.test(message.content)) {
        await message.delete().catch(() => {});
        const warn = await message.channel.send({ content: `${message.author}, invite links are not allowed.` }).catch(() => null);
        if (warn) setTimeout(() => warn.delete().catch(() => {}), 5000);
        return;
      }
    }

    if (automod.anti_spam) {
      const key = `${message.guild.id}:${message.author.id}`;
      const now = Date.now();
      const window = 5000;
      const threshold = automod.spam_threshold || 5;
      let stamps = spamMap.get(key) || [];
      stamps = stamps.filter(t => now - t < window);
      stamps.push(now);
      spamMap.set(key, stamps);
      if (stamps.length >= threshold) {
        spamMap.set(key, []);
        await message.delete().catch(() => {});
        try { await message.member.timeout(60_000, 'AutoMod: spam'); } catch {}
        const warn = await message.channel.send({ content: `${message.author} has been timed out for spam.` }).catch(() => null);
        if (warn) setTimeout(() => warn.delete().catch(() => {}), 5000);
      }
    }
  }
};
