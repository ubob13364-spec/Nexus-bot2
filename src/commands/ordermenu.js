const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { OrderMenu, OrderOption, TicketCategory, TicketPanel } = require('../database/models');
const { isAdmin } = require('../utils/permissions');
const { errorEmbed, successEmbed, infoEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ordermenu')
    .setDescription('Manage order dropdown menus')
    .addSubcommand(s => s.setName('create')
      .setDescription('Create an order dropdown menu')
      .addStringOption(o => o.setName('name').setDescription('Menu name').setRequired(true))
      .addStringOption(o => o.setName('placeholder').setDescription('Dropdown placeholder text'))
      .addStringOption(o => o.setName('description').setDescription('Description'))
      .addIntegerOption(o => o.setName('category_id').setDescription('Linked ticket category ID (purchase)'))
      .addIntegerOption(o => o.setName('panel_id').setDescription('Panel ID to attach to')))
    .addSubcommand(s => s.setName('edit')
      .setDescription('Edit an order menu')
      .addIntegerOption(o => o.setName('id').setDescription('Menu ID').setRequired(true))
      .addStringOption(o => o.setName('name').setDescription('New name'))
      .addStringOption(o => o.setName('placeholder').setDescription('New placeholder'))
      .addIntegerOption(o => o.setName('category_id').setDescription('Linked category ID')))
    .addSubcommand(s => s.setName('delete')
      .setDescription('Delete an order menu')
      .addIntegerOption(o => o.setName('id').setDescription('Menu ID').setRequired(true)))
    .addSubcommand(s => s.setName('list')
      .setDescription('List all order menus')),

  async execute(interaction) {
    if (!isAdmin(interaction.member, interaction.guildId) && !interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({ embeds: [errorEmbed('Denied', 'Only administrators can manage order menus.')], ephemeral: true });
    }
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId;

    if (sub === 'create') {
      const menu = OrderMenu.create({
        guild_id: guildId,
        name: interaction.options.getString('name'),
        placeholder: interaction.options.getString('placeholder') || 'Select an item to order...',
        description: interaction.options.getString('description'),
        category_id: interaction.options.getInteger('category_id'),
        panel_id: interaction.options.getInteger('panel_id')
      });
      return interaction.reply({
        embeds: [successEmbed('Menu Created', `Order menu **#${menu.id}: ${menu.name}** created.\nAdd products with \`/products add menu_id:${menu.id}\`\nThen re-send the panel with \`/ticket panel\`.`)],
        ephemeral: true
      });
    }

    if (sub === 'edit') {
      const id = interaction.options.getInteger('id');
      const menu = OrderMenu.get(id);
      if (!menu || menu.guild_id !== guildId) {
        return interaction.reply({ embeds: [errorEmbed('Not Found', 'Menu not found.')], ephemeral: true });
      }
      const data = {};
      const name = interaction.options.getString('name');
      const placeholder = interaction.options.getString('placeholder');
      const categoryId = interaction.options.getInteger('category_id');
      if (name) data.name = name;
      if (placeholder) data.placeholder = placeholder;
      if (categoryId !== null) data.category_id = categoryId;
      OrderMenu.update(id, data);
      return interaction.reply({ embeds: [successEmbed('Updated', `Menu **#${id}** updated. Re-send panel if needed.`)], ephemeral: true });
    }

    if (sub === 'delete') {
      const id = interaction.options.getInteger('id');
      const menu = OrderMenu.get(id);
      if (!menu || menu.guild_id !== guildId) {
        return interaction.reply({ embeds: [errorEmbed('Not Found', 'Menu not found.')], ephemeral: true });
      }
      OrderMenu.delete(id);
      return interaction.reply({ embeds: [successEmbed('Deleted', `Menu **#${id}** deleted.`)], ephemeral: true });
    }

    if (sub === 'list') {
      const menus = OrderMenu.getByGuild(guildId);
      if (!menus.length) {
        return interaction.reply({ embeds: [infoEmbed('Order Menus', 'No menus yet. Use `/ordermenu create`.')], ephemeral: true });
      }
      const text = menus.map(m => {
        const count = OrderOption.getByMenu(m.id).length;
        return `**#${m.id}** ${m.name} — ${count} product(s)\n  Placeholder: \`${m.placeholder}\`${m.category_id ? ` • Category: ${m.category_id}` : ''}`;
      }).join('\n\n');
      return interaction.reply({ embeds: [infoEmbed('Order Menus', text)], ephemeral: true });
    }
  }
};
