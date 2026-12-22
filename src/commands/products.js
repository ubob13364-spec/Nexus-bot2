const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { Product, OrderMenu, OrderOption } = require('../database/models');
const { isAdmin } = require('../utils/permissions');
const { errorEmbed, successEmbed, infoEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('products')
    .setDescription('Manage order products and dropdown options')
    .addSubcommand(s => s.setName('add')
      .setDescription('Add a product/option to an order menu')
      .addIntegerOption(o => o.setName('menu_id').setDescription('Order menu ID').setRequired(true))
      .addStringOption(o => o.setName('name').setDescription('Product name').setRequired(true))
      .addStringOption(o => o.setName('price').setDescription('Display price (e.g. $19.99)').setRequired(true))
      .addStringOption(o => o.setName('description').setDescription('Description'))
      .addStringOption(o => o.setName('emoji').setDescription('Emoji'))
      .addNumberOption(o => o.setName('price_value').setDescription('Numeric price'))
      .addStringOption(o => o.setName('category').setDescription('Category tag')))
    .addSubcommand(s => s.setName('edit')
      .setDescription('Edit a product option')
      .addIntegerOption(o => o.setName('id').setDescription('Option ID').setRequired(true))
      .addStringOption(o => o.setName('name').setDescription('New name'))
      .addStringOption(o => o.setName('price').setDescription('New price'))
      .addStringOption(o => o.setName('description').setDescription('New description'))
      .addStringOption(o => o.setName('emoji').setDescription('New emoji')))
    .addSubcommand(s => s.setName('remove')
      .setDescription('Remove a product option')
      .addIntegerOption(o => o.setName('id').setDescription('Option ID').setRequired(true)))
    .addSubcommand(s => s.setName('list')
      .setDescription('List products in a menu or all menus')
      .addIntegerOption(o => o.setName('menu_id').setDescription('Menu ID (optional)'))),

  async execute(interaction) {
    if (!isAdmin(interaction.member, interaction.guildId) && !interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({ embeds: [errorEmbed('Denied', 'Only administrators can manage products.')], ephemeral: true });
    }
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId;

    if (sub === 'add') {
      const menuId = interaction.options.getInteger('menu_id');
      const menu = OrderMenu.get(menuId);
      if (!menu || menu.guild_id !== guildId) {
        return interaction.reply({ embeds: [errorEmbed('Not Found', 'Order menu not found. Use `/ordermenu list`.')], ephemeral: true });
      }
      const opt = OrderOption.create({
        menu_id: menuId,
        name: interaction.options.getString('name'),
        price: interaction.options.getString('price'),
        description: interaction.options.getString('description'),
        emoji: interaction.options.getString('emoji'),
        price_value: interaction.options.getNumber('price_value') || 0,
        category: interaction.options.getString('category') || 'General'
      });
      return interaction.reply({
        embeds: [successEmbed('Product Added', `**#${opt.id}** ${opt.emoji || ''} **${opt.name}** — ${opt.price}\nMenu: ${menu.name}`)],
        ephemeral: true
      });
    }

    if (sub === 'edit') {
      const id = interaction.options.getInteger('id');
      const opt = OrderOption.get(id);
      if (!opt) return interaction.reply({ embeds: [errorEmbed('Not Found', 'Option not found.')], ephemeral: true });
      const menu = OrderMenu.get(opt.menu_id);
      if (!menu || menu.guild_id !== guildId) {
        return interaction.reply({ embeds: [errorEmbed('Not Found', 'Option not found in this server.')], ephemeral: true });
      }
      const data = {};
      for (const key of ['name', 'price', 'description', 'emoji']) {
        const v = interaction.options.getString(key);
        if (v !== null) data[key] = v;
      }
      if (!Object.keys(data).length) {
        return interaction.reply({ embeds: [errorEmbed('Nothing to update', 'Provide at least one field.')], ephemeral: true });
      }
      OrderOption.update(id, data);
      return interaction.reply({ embeds: [successEmbed('Updated', `Product option **#${id}** updated.`)], ephemeral: true });
    }

    if (sub === 'remove') {
      const id = interaction.options.getInteger('id');
      const opt = OrderOption.get(id);
      if (!opt) return interaction.reply({ embeds: [errorEmbed('Not Found', 'Option not found.')], ephemeral: true });
      const menu = OrderMenu.get(opt.menu_id);
      if (!menu || menu.guild_id !== guildId) {
        return interaction.reply({ embeds: [errorEmbed('Not Found', 'Option not found in this server.')], ephemeral: true });
      }
      OrderOption.delete(id);
      return interaction.reply({ embeds: [successEmbed('Removed', `Product option **#${id}** removed.`)], ephemeral: true });
    }

    if (sub === 'list') {
      const menuId = interaction.options.getInteger('menu_id');
      if (menuId) {
        const menu = OrderMenu.get(menuId);
        if (!menu || menu.guild_id !== guildId) {
          return interaction.reply({ embeds: [errorEmbed('Not Found', 'Menu not found.')], ephemeral: true });
        }
        const opts = OrderOption.getByMenu(menuId);
        if (!opts.length) return interaction.reply({ embeds: [infoEmbed(menu.name, 'No products in this menu.')], ephemeral: true });
        const text = opts.map(o => `**#${o.id}** ${o.emoji || '•'} ${o.name} — \`${o.price}\`${o.description ? `\n   ${o.description}` : ''}`).join('\n');
        return interaction.reply({ embeds: [infoEmbed(`Products — ${menu.name}`, text)], ephemeral: true });
      }
      const menus = OrderMenu.getByGuild(guildId);
      if (!menus.length) return interaction.reply({ embeds: [infoEmbed('Products', 'No order menus. Create one with `/ordermenu create`.')], ephemeral: true });
      let text = '';
      for (const m of menus) {
        const opts = OrderOption.getByMenu(m.id);
        text += `**Menu #${m.id}: ${m.name}** (${opts.length} items)\n`;
        text += opts.map(o => `  #${o.id} ${o.emoji || '•'} ${o.name} — ${o.price}`).join('\n') || '  (empty)';
        text += '\n\n';
      }
      return interaction.reply({ embeds: [infoEmbed('All Products', text.slice(0, 4000))], ephemeral: true });
    }
  }
};
