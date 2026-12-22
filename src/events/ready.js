const { ActivityType } = require('discord.js');

module.exports = {
  name: 'ready',
  once: true,
  execute(client) {
    console.log(`[Nexus] Logged in as ${client.user.tag}`);
    console.log(`[Nexus] Serving ${client.guilds.cache.size} guild(s)`);

    client.user.setPresence({
      activities: [{ name: 'Cheapest Service — Nightstore', type: ActivityType.Watching }],
      status: 'online'
    });

    const { Guild, Giveaway } = require('../database/models');
    for (const [id] of client.guilds.cache) {
      if (!Guild.get(id)) Guild.upsert(id);
    }

    // Giveaway end checker (every 30s)
    setInterval(async () => {
      try {
        const active = Giveaway.getAllActive();
        const now = Date.now();
        for (const g of active) {
          if (new Date(g.ends_at).getTime() <= now) {
            const { endGiveaway } = require('../commands/giveaway');
            await endGiveaway(client, g);
          }
        }
      } catch (e) {
        console.error('[Giveaway] Timer error:', e.message);
      }
    }, 30000);
  }
};
