const { SlashCommandBuilder } = require('discord.js');
const { Order, Customer, UserEmail } = require('../database/models');
const { isStaff } = require('../utils/permissions');
const { errorEmbed, successEmbed, infoEmbed } = require('../utils/embeds');
const { notifyUser } = require('../utils/email');

const STATUSES = ['pending', 'processing', 'completed', 'cancelled'];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('order')
    .setDescription('Order management')
    .addSubcommand(s => s.setName('status').setDescription('Update order status')
      .addIntegerOption(o => o.setName('id').setDescription('Order ID').setRequired(true))
      .addStringOption(o => o.setName('status').setDescription('New status').setRequired(true)
        .addChoices(
          { name: 'Pending', value: 'pending' },
          { name: 'Processing', value: 'processing' },
          { name: 'Completed', value: 'completed' },
          { name: 'Cancelled', value: 'cancelled' }
        )))
    .addSubcommand(s => s.setName('view').setDescription('View an order')
      .addIntegerOption(o => o.setName('id').setDescription('Order ID').setRequired(true)))
    .addSubcommand(s => s.setName('list').setDescription('List orders')
      .addStringOption(o => o.setName('status').setDescription('Filter by status').setRequired(false)
        .addChoices(
          { name: 'Pending', value: 'pending' },
          { name: 'Processing', value: 'processing' },
          { name: 'Completed', value: 'completed' },
          { name: 'Cancelled', value: 'cancelled' }
        )))
    .addSubcommand(s => s.setName('note').setDescription('Add note to order')
      .addIntegerOption(o => o.setName('id').setDescription('Order ID').setRequired(true))
      .addStringOption(o => o.setName('note').setDescription('Note').setRequired(true))),

  async execute(interaction) {
    if (!isStaff(interaction.member, interaction.guildId)) {
      return interaction.reply({ embeds: [errorEmbed('Denied', 'Only staff can manage orders.')], ephemeral: true });
    }
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId;

    if (sub === 'status') {
      const id = interaction.options.getInteger('id');
      const status = interaction.options.getString('status');
      const order = Order.get(id);
      if (!order || order.guild_id !== guildId) {
        return interaction.reply({ embeds: [errorEmbed('Not Found', 'Order not found.')], ephemeral: true });
      }
      const data = { status, staff_id: interaction.user.id };
      if (status === 'completed') data.completed_at = new Date().toISOString();
      Order.update(id, data);

      // Notify customer
      try {
        const user = await interaction.client.users.fetch(order.user_id);
        await user.send({ embeds: [infoEmbed('Order Update', `Your order **#${id}** (${order.product_name || 'item'}) is now **${status}**.`)] });
      } catch {}
      await notifyUser(order.user_id, `Order #${id} Update`, `Your order status is now: ${status}`, null, guildId);

      // Track customer stats
      if (status === 'completed') {
        const c = Customer.upsert(guildId, order.user_id);
        const priceVal = parseFloat(String(order.product_price || '0').replace(/[^0-9.]/g, '')) || 0;
        Customer.upsert(guildId, order.user_id, {
          total_orders: (c.total_orders || 0) + 1,
          total_spent: (c.total_spent || 0) + priceVal
        });
      }

      return interaction.reply({ embeds: [successEmbed('Updated', `Order **#${id}** status set to **${status}**.`)] });
    }

    if (sub === 'view') {
      const id = interaction.options.getInteger('id');
      const order = Order.get(id);
      if (!order || order.guild_id !== guildId) {
        return interaction.reply({ embeds: [errorEmbed('Not Found', 'Order not found.')], ephemeral: true });
      }
      const embed = infoEmbed(`Order #${order.id}`, null)
        .addFields(
          { name: 'Customer', value: `<@${order.user_id}>`, inline: true },
          { name: 'Status', value: order.status, inline: true },
          { name: 'Product', value: order.product_name || '—', inline: true },
          { name: 'Price', value: order.product_price || '—', inline: true },
          { name: 'Staff', value: order.staff_id ? `<@${order.staff_id}>` : '—', inline: true },
          { name: 'Created', value: `<t:${Math.floor(new Date(order.created_at).getTime() / 1000)}:f>`, inline: true },
          { name: 'Notes', value: order.notes || 'None', inline: false }
        );
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    if (sub === 'list') {
      const status = interaction.options.getString('status');
      const orders = Order.getByGuild(guildId, status).slice(0, 20);
      if (!orders.length) return interaction.reply({ embeds: [infoEmbed('Orders', 'No orders found.')], ephemeral: true });
      const text = orders.map(o => `**#${o.id}** <@${o.user_id}> — ${o.product_name || 'Item'} \`${o.status}\` ${o.product_price || ''}`).join('\n');
      return interaction.reply({ embeds: [infoEmbed('Orders', text)], ephemeral: true });
    }

    if (sub === 'note') {
      const id = interaction.options.getInteger('id');
      const note = interaction.options.getString('note');
      const order = Order.get(id);
      if (!order || order.guild_id !== guildId) {
        return interaction.reply({ embeds: [errorEmbed('Not Found', 'Order not found.')], ephemeral: true });
      }
      const notes = order.notes ? `${order.notes}\n• ${note}` : `• ${note}`;
      Order.update(id, { notes });
      return interaction.reply({ embeds: [successEmbed('Note Added', `Note added to order #${id}.`)], ephemeral: true });
    }
  }
};
