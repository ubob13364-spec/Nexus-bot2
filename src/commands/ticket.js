const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { TicketPanel, TicketCategory, OrderMenu, Guild } = require('../database/models');
const { panelEmbed, createPanelComponents, errorEmbed, successEmbed } = require('../utils/embeds');
const { isAdmin } = require('../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('Ticket panel and management')
    .addSubcommand(sub =>
      sub.setName('panel')
        .setDescription('Send or update the ticket panel')
        .addChannelOption(opt => opt.setName('channel').setDescription('Channel to send the panel').setRequired(false))
    )
    .addSubcommand(sub =>
      sub.setName('setup')
        .setDescription('Quick setup of default ticket categories')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    // Always acknowledge first — prevents DiscordAPIError 10062
    if (!interaction.deferred && !interaction.replied) {
      await interaction.deferReply({ ephemeral: true });
    }

    if (sub === 'setup') {
      if (!isAdmin(interaction.member, interaction.guildId) && !interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
        return interaction.editReply({ embeds: [errorEmbed('Permission Denied', 'Only administrators can run setup.')] });
      }

      Guild.upsert(interaction.guildId);

      let panels = TicketPanel.getByGuild(interaction.guildId);
      let panel;
      if (panels.length === 0) {
        panel = TicketPanel.create({
          guild_id: interaction.guildId,
          name: 'Main Support Panel',
          embed_title: 'Nexus Support',
          embed_description: 'Welcome to our support system.\n\nSelect a category below to open a ticket. Our staff will assist you as soon as possible.',
          embed_color: '#7C3AED'
        });
      } else {
        panel = panels[0];
      }

      const existing = TicketCategory.getByGuild(interaction.guildId);
      const defaults = [
        { name: 'General Support', description: 'General questions and assistance', emoji: '💬', category_type: 'support', priority: 'Medium' },
        { name: 'Purchase Support', description: 'Help with orders and purchases', emoji: '🛒', category_type: 'purchase', priority: 'High' },
        { name: 'Billing', description: 'Billing and payment inquiries', emoji: '💳', category_type: 'billing', priority: 'High' },
        { name: 'Partnerships', description: 'Partnership and collaboration requests', emoji: '🤝', category_type: 'partnership', priority: 'Medium' },
        { name: 'Reports', description: 'Report a user or issue', emoji: '🚨', category_type: 'report', priority: 'Urgent' }
      ];

      for (const d of defaults) {
        if (!existing.find(c => c.name === d.name)) {
          TicketCategory.create({ ...d, guild_id: interaction.guildId, panel_id: panel.id });
        }
      }

      return interaction.editReply({
        embeds: [successEmbed('Setup Complete', 'Default ticket categories and panel have been created.\n\nUse `/ticket panel` to send the panel, and configure with `/config`, `/category`, `/ordermenu`, and `/products`.')]
      });
    }

    if (sub === 'panel') {
      if (!isAdmin(interaction.member, interaction.guildId) && !interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
        return interaction.editReply({ embeds: [errorEmbed('Permission Denied', 'Only administrators can send panels.')] });
      }

      const channel = interaction.options.getChannel('channel') || interaction.channel;
      const panels = TicketPanel.getByGuild(interaction.guildId);
      if (panels.length === 0) {
        return interaction.editReply({
          embeds: [errorEmbed('No Panel', 'No ticket panel found. Run `/ticket setup` first.')]
        });
      }

      const panel = panels[0];
      const categories = TicketCategory.getByPanel(panel.id);
      const orderMenus = OrderMenu.getByGuild(interaction.guildId).filter(m => m.panel_id === panel.id || !m.panel_id);

      const embed = panelEmbed(panel, categories, orderMenus);
      const components = createPanelComponents(panel, categories, orderMenus);

      if (components.length === 0) {
        return interaction.editReply({
          embeds: [errorEmbed('Empty Panel', 'No categories or order menus configured. Add them with `/category` / `/ordermenu` or run `/ticket setup`.')]
        });
      }

      const msg = await channel.send({ embeds: [embed], components });

      TicketPanel.update(panel.id, { channel_id: channel.id, message_id: msg.id });
      Guild.upsert(interaction.guildId, { panel_channel_id: channel.id, panel_message_id: msg.id });

      return interaction.editReply({
        embeds: [successEmbed('Panel Sent', `Ticket panel has been sent to ${channel}.`)]
      });
    }
  }
};
