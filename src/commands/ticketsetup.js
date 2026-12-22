const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { Guild } = require('../database/models');
const { isAdmin } = require('../utils/permissions');
const { errorEmbed, successEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ticketsetup')
    .setDescription('Configure ticket system settings')
    .addSubcommand(sub =>
      sub.setName('category')
        .setDescription('Set the Discord category for new tickets')
        .addChannelOption(opt => opt.setName('category').setDescription('Category channel').addChannelTypes(ChannelType.GuildCategory).setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('logs')
        .setDescription('Set the log channel')
        .addChannelOption(opt => opt.setName('channel').setDescription('Log channel').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('transcripts')
        .setDescription('Set the transcript channel')
        .addChannelOption(opt => opt.setName('channel').setDescription('Transcript channel').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('staffrole')
        .setDescription('Add a staff role')
        .addRoleOption(opt => opt.setName('role').setDescription('Staff role').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('adminrole')
        .setDescription('Add an admin role')
        .addRoleOption(opt => opt.setName('role').setDescription('Admin role').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('prefix')
        .setDescription('Set ticket channel name prefix')
        .addStringOption(opt => opt.setName('prefix').setDescription('Prefix (e.g. ticket)').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('maxopen')
        .setDescription('Max open tickets per user')
        .addIntegerOption(opt => opt.setName('count').setDescription('Maximum open tickets').setRequired(true).setMinValue(1).setMaxValue(10))
    )
    .addSubcommand(sub =>
      sub.setName('webhook')
        .setDescription('Set the Discord webhook URL for ticket alerts')
        .addStringOption(opt => opt.setName('url').setDescription('Discord webhook URL').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('webhooktoggle')
        .setDescription('Enable or disable webhook ticket alerts')
        .addBooleanOption(opt => opt.setName('enabled').setDescription('Enable webhook alerts').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('webhooktest')
        .setDescription('Send a test message to the configured webhook')
    )
    .addSubcommand(sub =>
      sub.setName('view')
        .setDescription('View current configuration')
    ),

  async execute(interaction) {
    if (!isAdmin(interaction.member, interaction.guildId) && !interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Only administrators can configure the ticket system.')], ephemeral: true });
    }

    const sub = interaction.options.getSubcommand();
    let config = Guild.get(interaction.guildId) || Guild.upsert(interaction.guildId);

    if (sub === 'category') {
      const cat = interaction.options.getChannel('category');
      Guild.upsert(interaction.guildId, { ticket_category_id: cat.id });
      return interaction.reply({ embeds: [successEmbed('Updated', `Ticket category set to **${cat.name}**.`)], ephemeral: true });
    }

    if (sub === 'logs') {
      const ch = interaction.options.getChannel('channel');
      Guild.upsert(interaction.guildId, { log_channel_id: ch.id });
      return interaction.reply({ embeds: [successEmbed('Updated', `Log channel set to ${ch}.`)], ephemeral: true });
    }

    if (sub === 'transcripts') {
      const ch = interaction.options.getChannel('channel');
      Guild.upsert(interaction.guildId, { transcript_channel_id: ch.id });
      return interaction.reply({ embeds: [successEmbed('Updated', `Transcript channel set to ${ch}.`)], ephemeral: true });
    }

    if (sub === 'staffrole') {
      const role = interaction.options.getRole('role');
      let roles = [];
      try { roles = JSON.parse(config.staff_role_ids || '[]'); } catch {}
      if (!roles.includes(role.id)) roles.push(role.id);
      Guild.upsert(interaction.guildId, { staff_role_ids: JSON.stringify(roles) });
      return interaction.reply({ embeds: [successEmbed('Updated', `Staff role **${role.name}** added.`)], ephemeral: true });
    }

    if (sub === 'adminrole') {
      const role = interaction.options.getRole('role');
      let roles = [];
      try { roles = JSON.parse(config.admin_role_ids || '[]'); } catch {}
      if (!roles.includes(role.id)) roles.push(role.id);
      Guild.upsert(interaction.guildId, { admin_role_ids: JSON.stringify(roles) });
      return interaction.reply({ embeds: [successEmbed('Updated', `Admin role **${role.name}** added.`)], ephemeral: true });
    }

    if (sub === 'prefix') {
      const prefix = interaction.options.getString('prefix').toLowerCase().replace(/[^a-z0-9-]/g, '');
      Guild.upsert(interaction.guildId, { ticket_prefix: prefix });
      return interaction.reply({ embeds: [successEmbed('Updated', `Ticket prefix set to \`${prefix}\`.`)], ephemeral: true });
    }

    if (sub === 'maxopen') {
      const count = interaction.options.getInteger('count');
      Guild.upsert(interaction.guildId, { max_open_tickets: count });
      return interaction.reply({ embeds: [successEmbed('Updated', `Max open tickets per user set to **${count}**.`)], ephemeral: true });
    }

    if (sub === 'webhook') {
      const { isValidWebhookUrl, sendWebhookAlert } = require('../utils/webhook');
      const url = interaction.options.getString('url').trim();
      if (!isValidWebhookUrl(url)) {
        return interaction.reply({
          embeds: [errorEmbed('Invalid URL', 'Please provide a valid Discord webhook URL.\nExample: `https://discord.com/api/webhooks/ID/TOKEN`')],
          ephemeral: true
        });
      }
      Guild.upsert(interaction.guildId, { webhook_url: url, webhook_enabled: 1 });
      return interaction.reply({
        embeds: [successEmbed('Webhook Saved', 'Ticket alerts will be sent to this webhook.\nUse `/ticketsetup webhooktest` to verify, or `/ticketsetup webhooktoggle` to disable.')],
        ephemeral: true
      });
    }

    if (sub === 'webhooktoggle') {
      const enabled = interaction.options.getBoolean('enabled');
      Guild.upsert(interaction.guildId, { webhook_enabled: enabled ? 1 : 0 });
      return interaction.reply({
        embeds: [successEmbed('Webhook Updated', `Webhook ticket alerts are now **${enabled ? 'enabled' : 'disabled'}**.`)],
        ephemeral: true
      });
    }

    if (sub === 'webhooktest') {
      const { sendWebhookAlert, isValidWebhookUrl } = require('../utils/webhook');
      config = Guild.get(interaction.guildId);
      if (!config?.webhook_url || !isValidWebhookUrl(config.webhook_url)) {
        return interaction.reply({
          embeds: [errorEmbed('Not Configured', 'No valid webhook URL set. Use `/ticketsetup webhook` first.')],
          ephemeral: true
        });
      }
      // Temporarily ensure enabled for test
      const wasEnabled = config.webhook_enabled;
      if (!wasEnabled) Guild.upsert(interaction.guildId, { webhook_enabled: 1 });

      const ok = await sendWebhookAlert(interaction.guildId, 'created', {
        ticket: {
          id: 0,
          status: 'open',
          priority: 'Medium',
          user_id: interaction.user.id,
          subject: 'Webhook Test Alert'
        },
        actorId: interaction.user.id,
        channelName: 'test-channel',
        guildName: interaction.guild.name,
        details: 'This is a test alert from Nexus. If you see this, webhooks are working.'
      });

      if (!wasEnabled) Guild.upsert(interaction.guildId, { webhook_enabled: 0 });

      if (ok) {
        return interaction.reply({ embeds: [successEmbed('Test Sent', 'A test alert was sent to your webhook.')], ephemeral: true });
      }
      return interaction.reply({
        embeds: [errorEmbed('Test Failed', 'Could not reach the webhook. Check the URL and that the webhook still exists.')],
        ephemeral: true
      });
    }

    if (sub === 'view') {
      config = Guild.get(interaction.guildId);
      let staffRoles = [], adminRoles = [];
      try { staffRoles = JSON.parse(config.staff_role_ids || '[]'); } catch {}
      try { adminRoles = JSON.parse(config.admin_role_ids || '[]'); } catch {}
      let webhookEvents = [];
      try { webhookEvents = JSON.parse(config.webhook_events || '[]'); } catch {}

      const webhookStatus = config.webhook_url
        ? (config.webhook_enabled !== 0 ? 'Enabled' : 'Disabled') + ` (\`${config.webhook_url.slice(0, 40)}...\`)`
        : 'Not set';

      const embed = successEmbed('Nexus Configuration', null)
        .addFields(
          { name: 'Ticket Category', value: config.ticket_category_id ? `<#${config.ticket_category_id}>` : 'Not set', inline: true },
          { name: 'Log Channel', value: config.log_channel_id ? `<#${config.log_channel_id}>` : 'Not set', inline: true },
          { name: 'Transcript Channel', value: config.transcript_channel_id ? `<#${config.transcript_channel_id}>` : 'Not set', inline: true },
          { name: 'Prefix', value: config.ticket_prefix || 'ticket', inline: true },
          { name: 'Max Open', value: String(config.max_open_tickets || 1), inline: true },
          { name: 'Webhook Alerts', value: webhookStatus, inline: false },
          { name: 'Webhook Events', value: webhookEvents.length ? webhookEvents.join(', ') : 'defaults', inline: false },
          { name: 'Staff Roles', value: staffRoles.length ? staffRoles.map(r => `<@&${r}>`).join(', ') : 'None', inline: false },
          { name: 'Admin Roles', value: adminRoles.length ? adminRoles.map(r => `<@&${r}>`).join(', ') : 'None', inline: false }
        );
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }
  }
};
