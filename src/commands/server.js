const { SlashCommandBuilder, ChannelType, PermissionFlagsBits } = require('discord.js');
const { WelcomeConfig, AutoMod, Guild } = require('../database/models');
const { isAdmin } = require('../utils/permissions');
const { errorEmbed, successEmbed, infoEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('server')
    .setDescription('Server configuration')
    .addSubcommand(s => s.setName('stats').setDescription('View server statistics'))
    .addSubcommand(s => s.setName('welcome').setDescription('Configure welcome messages')
      .addBooleanOption(o => o.setName('enabled').setDescription('Enable welcome').setRequired(true))
      .addChannelOption(o => o.setName('channel').setDescription('Welcome channel'))
      .addStringOption(o => o.setName('message').setDescription('Welcome message ({user}, {server}, {memberCount})')))
    .addSubcommand(s => s.setName('autorole').setDescription('Set auto-roles for new members')
      .addRoleOption(o => o.setName('role').setDescription('Role to auto-assign').setRequired(true))
      .addBooleanOption(o => o.setName('remove').setDescription('Remove this auto-role').setRequired(false)))
    .addSubcommand(s => s.setName('automod').setDescription('Toggle auto-moderation')
      .addBooleanOption(o => o.setName('antispam').setDescription('Anti-spam'))
      .addBooleanOption(o => o.setName('antiinvite').setDescription('Anti Discord invites')))
    .addSubcommand(s => s.setName('modlog').setDescription('Set moderation log channel')
      .addChannelOption(o => o.setName('channel').setDescription('Mod log channel').setRequired(true))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId;

    if (sub === 'stats') {
      const g = interaction.guild;
      await g.members.fetch().catch(() => {});
      const embed = infoEmbed(`${g.name} Statistics`, null)
        .setThumbnail(g.iconURL())
        .addFields(
          { name: 'Members', value: String(g.memberCount), inline: true },
          { name: 'Channels', value: String(g.channels.cache.size), inline: true },
          { name: 'Roles', value: String(g.roles.cache.size), inline: true },
          { name: 'Owner', value: `<@${g.ownerId}>`, inline: true },
          { name: 'Created', value: `<t:${Math.floor(g.createdTimestamp / 1000)}:D>`, inline: true },
          { name: 'Boosts', value: `${g.premiumSubscriptionCount || 0} (Level ${g.premiumTier})`, inline: true }
        );
      return interaction.reply({ embeds: [embed] });
    }

    if (!isAdmin(interaction.member, guildId) && !interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({ embeds: [errorEmbed('Denied', 'Only administrators can configure the server.')], ephemeral: true });
    }

    if (sub === 'welcome') {
      const enabled = interaction.options.getBoolean('enabled');
      const channel = interaction.options.getChannel('channel');
      const message = interaction.options.getString('message');
      const data = { enabled: enabled ? 1 : 0 };
      if (channel) data.channel_id = channel.id;
      if (message) data.message = message;
      WelcomeConfig.update(guildId, data);
      return interaction.reply({ embeds: [successEmbed('Welcome Updated', `Welcome messages are **${enabled ? 'enabled' : 'disabled'}**.`)], ephemeral: true });
    }

    if (sub === 'autorole') {
      const role = interaction.options.getRole('role');
      const remove = interaction.options.getBoolean('remove');
      const cfg = WelcomeConfig.get(guildId);
      let roles = [];
      try { roles = JSON.parse(cfg.auto_role_ids || '[]'); } catch {}
      if (remove) roles = roles.filter(r => r !== role.id);
      else if (!roles.includes(role.id)) roles.push(role.id);
      WelcomeConfig.update(guildId, { auto_role_ids: JSON.stringify(roles) });
      return interaction.reply({ embeds: [successEmbed('Auto-Role', remove ? `Removed ${role}.` : `Added ${role} as auto-role.`)], ephemeral: true });
    }

    if (sub === 'automod') {
      const data = {};
      const antispam = interaction.options.getBoolean('antispam');
      const antiinvite = interaction.options.getBoolean('antiinvite');
      if (antispam !== null) data.anti_spam = antispam ? 1 : 0;
      if (antiinvite !== null) data.anti_invite = antiinvite ? 1 : 0;
      AutoMod.update(guildId, data);
      return interaction.reply({ embeds: [successEmbed('AutoMod Updated', 'Auto-moderation settings saved.')], ephemeral: true });
    }

    if (sub === 'modlog') {
      const channel = interaction.options.getChannel('channel');
      Guild.upsert(guildId, { mod_log_channel_id: channel.id });
      return interaction.reply({ embeds: [successEmbed('Mod Log', `Moderation log channel set to ${channel}.`)], ephemeral: true });
    }
  }
};
