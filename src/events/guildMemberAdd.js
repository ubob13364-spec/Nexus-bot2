const { EmbedBuilder } = require('discord.js');
const { WelcomeConfig } = require('../database/models');
const { COLORS } = require('../utils/embeds');

module.exports = {
  name: 'guildMemberAdd',
  async execute(member) {
    const cfg = WelcomeConfig.get(member.guild.id);
    if (!cfg) return;

    // Auto roles
    try {
      const roleIds = JSON.parse(cfg.auto_role_ids || '[]');
      for (const rid of roleIds) {
        await member.roles.add(rid).catch(() => {});
      }
    } catch {}

    if (!cfg.enabled || !cfg.channel_id) return;
    const channel = member.guild.channels.cache.get(cfg.channel_id);
    if (!channel) return;

    const replace = (text) => (text || '')
      .replace(/\{user\}/g, `${member}`)
      .replace(/\{server\}/g, member.guild.name)
      .replace(/\{memberCount\}/g, String(member.guild.memberCount))
      .replace(/\{username\}/g, member.user.username);

    if (cfg.embed_enabled) {
      const color = cfg.embed_color ? parseInt(cfg.embed_color.replace('#', ''), 16) : COLORS.nexus;
      const embed = new EmbedBuilder()
        .setColor(color)
        .setTitle(replace(cfg.embed_title || 'Welcome!'))
        .setDescription(replace(cfg.embed_description || cfg.message || 'Welcome!'))
        .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
        .setTimestamp();
      if (cfg.embed_image) embed.setImage(cfg.embed_image);
      await channel.send({ content: replace(cfg.message), embeds: [embed] }).catch(() => {});
    } else {
      await channel.send({ content: replace(cfg.message || `Welcome ${member}!`) }).catch(() => {});
    }
  }
};
