const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { TicketPanel, TicketCategory, OrderMenu } = require('../database/models');
const { isAdmin } = require('../utils/permissions');
const { errorEmbed, successEmbed, infoEmbed, panelEmbed, createPanelComponents } = require('../utils/embeds');
const { Guild } = require('../database/models');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('panel')
    .setDescription('Manage ticket panels')
    .addSubcommand(s => s.setName('create')
      .setDescription('Create a ticket panel')
      .addStringOption(o => o.setName('name').setDescription('Internal name').setRequired(true))
      .addStringOption(o => o.setName('title').setDescription('Embed title'))
      .addStringOption(o => o.setName('description').setDescription('Embed description'))
      .addStringOption(o => o.setName('color').setDescription('Hex color e.g. #7C3AED')))
    .addSubcommand(s => s.setName('edit')
      .setDescription('Edit panel embed')
      .addIntegerOption(o => o.setName('id').setDescription('Panel ID').setRequired(true))
      .addStringOption(o => o.setName('title').setDescription('Embed title'))
      .addStringOption(o => o.setName('description').setDescription('Embed description'))
      .addStringOption(o => o.setName('color').setDescription('Hex color')))
    .addSubcommand(s => s.setName('send')
      .setDescription('Send a panel to a channel')
      .addIntegerOption(o => o.setName('id').setDescription('Panel ID (default: first)'))
      .addChannelOption(o => o.setName('channel').setDescription('Channel')))
    .addSubcommand(s => s.setName('list')
      .setDescription('List panels')),

  async execute(interaction) {
    if (!isAdmin(interaction.member, interaction.guildId) && !interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({ embeds: [errorEmbed('Denied', 'Only administrators can manage panels.')], ephemeral: true });
    }
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId;

    if (sub === 'create') {
      const panel = TicketPanel.create({
        guild_id: guildId,
        name: interaction.options.getString('name'),
        embed_title: interaction.options.getString('title') || 'Nexus Support',
        embed_description: interaction.options.getString('description') || 'Select a category below to open a ticket.',
        embed_color: interaction.options.getString('color') || '#7C3AED'
      });
      return interaction.reply({
        embeds: [successEmbed('Panel Created', `Panel **#${panel.id}: ${panel.name}**\nAdd categories with \`/category add\`, then \`/panel send\`.`)],
        ephemeral: true
      });
    }

    if (sub === 'edit') {
      const id = interaction.options.getInteger('id');
      const panel = TicketPanel.get(id);
      if (!panel || panel.guild_id !== guildId) {
        return interaction.reply({ embeds: [errorEmbed('Not Found', 'Panel not found.')], ephemeral: true });
      }
      const data = {};
      const title = interaction.options.getString('title');
      const description = interaction.options.getString('description');
      const color = interaction.options.getString('color');
      if (title) data.embed_title = title;
      if (description) data.embed_description = description;
      if (color) data.embed_color = color;
      TicketPanel.update(id, data);
      return interaction.reply({ embeds: [successEmbed('Updated', `Panel **#${id}** updated. Re-send with \`/panel send\`.`)], ephemeral: true });
    }

    if (sub === 'send') {
      const panels = TicketPanel.getByGuild(guildId);
      if (!panels.length) {
        return interaction.reply({ embeds: [errorEmbed('No Panel', 'Create one with `/panel create` or `/ticket setup`.')], ephemeral: true });
      }
      const id = interaction.options.getInteger('id');
      const panel = id ? TicketPanel.get(id) : panels[0];
      if (!panel || panel.guild_id !== guildId) {
        return interaction.reply({ embeds: [errorEmbed('Not Found', 'Panel not found.')], ephemeral: true });
      }
      const channel = interaction.options.getChannel('channel') || interaction.channel;
      const categories = TicketCategory.getByPanel(panel.id).length
        ? TicketCategory.getByPanel(panel.id)
        : TicketCategory.getByGuild(guildId);
      const orderMenus = OrderMenu.getByGuild(guildId).filter(m => !m.panel_id || m.panel_id === panel.id);
      const embed = panelEmbed(panel, categories, orderMenus);
      const components = createPanelComponents(panel, categories, orderMenus);
      if (!components.length) {
        return interaction.reply({
          embeds: [errorEmbed('Empty Panel', 'Add categories (`/category add`) or order menus (`/ordermenu create`) first.')],
          ephemeral: true
        });
      }
      const msg = await channel.send({ embeds: [embed], components });
      TicketPanel.update(panel.id, { channel_id: channel.id, message_id: msg.id });
      Guild.upsert(guildId, { panel_channel_id: channel.id, panel_message_id: msg.id });
      return interaction.reply({ embeds: [successEmbed('Panel Sent', `Panel sent to ${channel}.`)], ephemeral: true });
    }

    if (sub === 'list') {
      const panels = TicketPanel.getByGuild(guildId);
      if (!panels.length) {
        return interaction.reply({ embeds: [infoEmbed('Panels', 'None. Use `/panel create` or `/ticket setup`.')], ephemeral: true });
      }
      const text = panels.map(p => `**#${p.id}** ${p.name}\n  Title: ${p.embed_title}\n  Channel: ${p.channel_id ? `<#${p.channel_id}>` : 'not sent'}`).join('\n\n');
      return interaction.reply({ embeds: [infoEmbed('Panels', text)], ephemeral: true });
    }
  }
};
