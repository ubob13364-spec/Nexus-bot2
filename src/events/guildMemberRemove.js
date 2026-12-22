const { WelcomeConfig } = require('../database/models');

module.exports = {
  name: 'guildMemberRemove',
  async execute(member) {
    const cfg = WelcomeConfig.get(member.guild.id);
    if (!cfg || !cfg.goodbye_enabled || !cfg.goodbye_channel_id) return;
    const channel = member.guild.channels.cache.get(cfg.goodbye_channel_id);
    if (!channel) return;
    const text = (cfg.goodbye_message || '{user} has left the server.')
      .replace(/\{user\}/g, member.user.tag)
      .replace(/\{server\}/g, member.guild.name)
      .replace(/\{memberCount\}/g, String(member.guild.memberCount));
    await channel.send({ content: text }).catch(() => {});
  }
};
