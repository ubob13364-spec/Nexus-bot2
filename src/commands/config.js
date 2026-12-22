const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { Guild, WelcomeConfig, AutoMod } = require('../database/models');
const { isAdmin } = require('../utils/permissions');
const { errorEmbed, successEmbed, infoEmbed } = require('../utils/embeds');
const { isValidWebhookUrl, sendWebhookAlert } = require('../utils/webhook');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('config')
    .setDescription('Bot configuration (Discord-only — no dashboard)')
    .addSubcommand(s => s.setName('view').setDescription('View all settings'))
    .addSubcommand(s => s.setName('prefix')
      .setDescription('Ticket channel name prefix')
      .addStringOption(o => o.setName('value').setDescription('Prefix').setRequired(true)))
    .addSubcommand(s => s.setName('maxopen')
      .setDescription('Max open tickets per user')
      .addIntegerOption(o => o.setName('count').setDescription('1-10').setRequired(true).setMinValue(1).setMaxValue(10)))
    .addSubcommand(s => s.setName('welcome-msg')
      .setDescription('Default ticket welcome message')
      .addStringOption(o => o.setName('message').setDescription('Message').setRequired(true)))
    .addSubcommand(s => s.setName('ticket-category')
      .setDescription('Discord category for new tickets')
      .addChannelOption(o => o.setName('category').setDescription('Category').addChannelTypes(ChannelType.GuildCategory).setRequired(true)))
    .addSubcommand(s => s.setName('logs')
      .setDescription('Ticket log channel')
      .addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true)))
    .addSubcommand(s => s.setName('transcripts')
      .setDescription('Transcript channel')
      .addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true)))
    .addSubcommand(s => s.setName('modlog')
      .setDescription('Moderation log channel')
      .addChannelOption(o => o.setName('channel').setDescription('Channel').setRequired(true)))
    .addSubcommand(s => s.setName('staffrole')
      .setDescription('Add a staff role')
      .addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true)))
    .addSubcommand(s => s.setName('adminrole')
      .setDescription('Add an admin role')
      .addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true)))
    .addSubcommand(s => s.setName('removestaffrole')
      .setDescription('Remove a staff role')
      .addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true)))
    .addSubcommand(s => s.setName('webhook')
      .setDescription('Set ticket alert webhook URL')
      .addStringOption(o => o.setName('url').setDescription('Discord webhook URL').setRequired(true)))
    .addSubcommand(s => s.setName('webhook-toggle')
      .setDescription('Enable/disable webhook alerts')
      .addBooleanOption(o => o.setName('enabled').setDescription('Enabled').setRequired(true)))
    .addSubcommand(s => s.setName('webhook-test')
      .setDescription('Send a test webhook alert'))
    .addSubcommand(s => s.setName('welcome')
      .setDescription('Member welcome messages')
      .addBooleanOption(o => o.setName('enabled').setDescription('Enable').setRequired(true))
      .addChannelOption(o => o.setName('channel').setDescription('Channel'))
      .addStringOption(o => o.setName('message').setDescription('Message ({user} {server} {memberCount})')))
    .addSubcommand(s => s.setName('autorole')
      .setDescription('Auto-role for new members')
      .addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true))
      .addBooleanOption(o => o.setName('remove').setDescription('Remove instead of add')))
    .addSubcommand(s => s.setName('automod')
      .setDescription('Toggle auto-moderation')
      .addBooleanOption(o => o.setName('antispam').setDescription('Anti-spam'))
      .addBooleanOption(o => o.setName('antiinvite').setDescription('Block invite links'))),

  async execute(interaction) {
    if (!isAdmin(interaction.member, interaction.guildId) && !interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({ embeds: [errorEmbed('Denied', 'Only administrators can change config.')], ephemeral: true });
    }
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId;
    let config = Guild.get(guildId) || Guild.upsert(guildId);

    const reply = (embed) => interaction.reply({ embeds: [embed], ephemeral: true });

    if (sub === 'view') {
      config = Guild.get(guildId);
      let staffRoles = [], adminRoles = [];
      try { staffRoles = JSON.parse(config.staff_role_ids || '[]'); } catch {}
      try { adminRoles = JSON.parse(config.admin_role_ids || '[]'); } catch {}
      const welcome = WelcomeConfig.get(guildId);
      const automod = AutoMod.get(guildId);
      const embed = infoEmbed('Nexus Configuration', null)
        .addFields(
          { name: 'Ticket Category', value: config.ticket_category_id ? `<#${config.ticket_category_id}>` : 'Not set', inline: true },
          { name: 'Log Channel', value: config.log_channel_id ? `<#${config.log_channel_id}>` : 'Not set', inline: true },
          { name: 'Transcripts', value: config.transcript_channel_id ? `<#${config.transcript_channel_id}>` : 'Not set', inline: true },
          { name: 'Mod Log', value: config.mod_log_channel_id ? `<#${config.mod_log_channel_id}>` : 'Not set', inline: true },
          { name: 'Prefix', value: config.ticket_prefix || 'ticket', inline: true },
          { name: 'Max Open', value: String(config.max_open_tickets || 1), inline: true },
          { name: 'Webhook', value: config.webhook_url ? (config.webhook_enabled !== 0 ? 'Enabled' : 'Disabled') : 'Not set', inline: true },
          { name: 'Welcome', value: welcome?.enabled ? `On → <#${welcome.channel_id}>` : 'Off', inline: true },
          { name: 'Anti-Spam', value: automod?.anti_spam ? 'On' : 'Off', inline: true },
          { name: 'Anti-Invite', value: automod?.anti_invite ? 'On' : 'Off', inline: true },
          { name: 'Staff Roles', value: staffRoles.length ? staffRoles.map(r => `<@&${r}>`).join(', ') : 'None', inline: false },
          { name: 'Admin Roles', value: adminRoles.length ? adminRoles.map(r => `<@&${r}>`).join(', ') : 'None', inline: false }
        );
      return reply(embed);
    }

    if (sub === 'prefix') {
      const value = interaction.options.getString('value').toLowerCase().replace(/[^a-z0-9-]/g, '');
      Guild.upsert(guildId, { ticket_prefix: value });
      return reply(successEmbed('Updated', `Ticket prefix set to \`${value}\`.`));
    }
    if (sub === 'maxopen') {
      const count = interaction.options.getInteger('count');
      Guild.upsert(guildId, { max_open_tickets: count });
      return reply(successEmbed('Updated', `Max open tickets: **${count}**.`));
    }
    if (sub === 'welcome-msg') {
      Guild.upsert(guildId, { welcome_message: interaction.options.getString('message') });
      return reply(successEmbed('Updated', 'Ticket welcome message saved.'));
    }
    if (sub === 'ticket-category') {
      const cat = interaction.options.getChannel('category');
      Guild.upsert(guildId, { ticket_category_id: cat.id });
      return reply(successEmbed('Updated', `Tickets will open under **${cat.name}**.`));
    }
    if (sub === 'logs') {
      const ch = interaction.options.getChannel('channel');
      Guild.upsert(guildId, { log_channel_id: ch.id });
      return reply(successEmbed('Updated', `Log channel: ${ch}`));
    }
    if (sub === 'transcripts') {
      const ch = interaction.options.getChannel('channel');
      Guild.upsert(guildId, { transcript_channel_id: ch.id });
      return reply(successEmbed('Updated', `Transcript channel: ${ch}`));
    }
    if (sub === 'modlog') {
      const ch = interaction.options.getChannel('channel');
      Guild.upsert(guildId, { mod_log_channel_id: ch.id });
      return reply(successEmbed('Updated', `Mod log channel: ${ch}`));
    }
    if (sub === 'staffrole') {
      const role = interaction.options.getRole('role');
      let roles = [];
      try { roles = JSON.parse(config.staff_role_ids || '[]'); } catch {}
      if (!roles.includes(role.id)) roles.push(role.id);
      Guild.upsert(guildId, { staff_role_ids: JSON.stringify(roles) });
      return reply(successEmbed('Updated', `Staff role **${role.name}** added.`));
    }
    if (sub === 'adminrole') {
      const role = interaction.options.getRole('role');
      let roles = [];
      try { roles = JSON.parse(config.admin_role_ids || '[]'); } catch {}
      if (!roles.includes(role.id)) roles.push(role.id);
      Guild.upsert(guildId, { admin_role_ids: JSON.stringify(roles) });
      return reply(successEmbed('Updated', `Admin role **${role.name}** added.`));
    }
    if (sub === 'removestaffrole') {
      const role = interaction.options.getRole('role');
      let roles = [];
      try { roles = JSON.parse(config.staff_role_ids || '[]'); } catch {}
      roles = roles.filter(r => r !== role.id);
      Guild.upsert(guildId, { staff_role_ids: JSON.stringify(roles) });
      return reply(successEmbed('Updated', `Staff role **${role.name}** removed.`));
    }
    if (sub === 'webhook') {
      const url = interaction.options.getString('url').trim();
      if (!isValidWebhookUrl(url)) {
        return reply(errorEmbed('Invalid URL', 'Use a Discord webhook URL: `https://discord.com/api/webhooks/...`'));
      }
      Guild.upsert(guildId, { webhook_url: url, webhook_enabled: 1 });
      return reply(successEmbed('Webhook Saved', 'Ticket alerts will post to this webhook. Use `/config webhook-test` to verify.'));
    }
    if (sub === 'webhook-toggle') {
      const enabled = interaction.options.getBoolean('enabled');
      Guild.upsert(guildId, { webhook_enabled: enabled ? 1 : 0 });
      return reply(successEmbed('Updated', `Webhook alerts **${enabled ? 'enabled' : 'disabled'}**.`));
    }
    if (sub === 'webhook-test') {
      config = Guild.get(guildId);
      if (!config?.webhook_url) return reply(errorEmbed('Not Set', 'Set a webhook with `/config webhook` first.'));
      const was = config.webhook_enabled;
      if (!was) Guild.upsert(guildId, { webhook_enabled: 1 });
      const ok = await sendWebhookAlert(guildId, 'created', {
        ticket: { id: 0, status: 'open', priority: 'Medium', user_id: interaction.user.id, subject: 'Webhook Test' },
        actorId: interaction.user.id,
        guildName: interaction.guild.name,
        details: 'Test alert from Nexus. Webhooks are working.'
      });
      if (!was) Guild.upsert(guildId, { webhook_enabled: 0 });
      return reply(ok ? successEmbed('Sent', 'Test alert delivered.') : errorEmbed('Failed', 'Could not reach webhook.'));
    }
    if (sub === 'welcome') {
      const enabled = interaction.options.getBoolean('enabled');
      const channel = interaction.options.getChannel('channel');
      const message = interaction.options.getString('message');
      const data = { enabled: enabled ? 1 : 0 };
      if (channel) data.channel_id = channel.id;
      if (message) data.message = message;
      WelcomeConfig.update(guildId, data);
      return reply(successEmbed('Welcome', `Member welcome **${enabled ? 'enabled' : 'disabled'}**.`));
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
      return reply(successEmbed('Auto-Role', remove ? `Removed ${role}.` : `Added ${role}.`));
    }
    if (sub === 'automod') {
      const data = {};
      const antispam = interaction.options.getBoolean('antispam');
      const antiinvite = interaction.options.getBoolean('antiinvite');
      if (antispam !== null) data.anti_spam = antispam ? 1 : 0;
      if (antiinvite !== null) data.anti_invite = antiinvite ? 1 : 0;
      AutoMod.update(guildId, data);
      return reply(successEmbed('AutoMod', 'Settings saved.'));
    }
  }
};
