const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { Customer, Order, UserEmail } = require('../database/models');
const { isStaff } = require('../utils/permissions');
const { errorEmbed, successEmbed, infoEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('customer')
    .setDescription('Customer management')
    .addSubcommand(s => s.setName('profile').setDescription('View customer profile')
      .addUserOption(o => o.setName('user').setDescription('Customer').setRequired(true)))
    .addSubcommand(s => s.setName('note').setDescription('Add a note to customer profile')
      .addUserOption(o => o.setName('user').setDescription('Customer').setRequired(true))
      .addStringOption(o => o.setName('note').setDescription('Note').setRequired(true)))
    .addSubcommand(s => s.setName('blacklist').setDescription('Blacklist a customer')
      .addUserOption(o => o.setName('user').setDescription('Customer').setRequired(true))
      .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true)))
    .addSubcommand(s => s.setName('unblacklist').setDescription('Remove customer from blacklist')
      .addUserOption(o => o.setName('user').setDescription('Customer').setRequired(true)))
    .addSubcommand(s => s.setName('orders').setDescription('View customer order history')
      .addUserOption(o => o.setName('user').setDescription('Customer').setRequired(true))),

  async execute(interaction) {
    if (!isStaff(interaction.member, interaction.guildId)) {
      return interaction.reply({ embeds: [errorEmbed('Denied', 'Only staff can manage customers.')], ephemeral: true });
    }
    const sub = interaction.options.getSubcommand();
    const user = interaction.options.getUser('user');
    const guildId = interaction.guildId;

    if (sub === 'profile') {
      const c = Customer.upsert(guildId, user.id);
      const email = UserEmail.get(user.id);
      const orders = Order.getByUser(guildId, user.id);
      const embed = infoEmbed(`Customer — ${user.tag}`, null)
        .setThumbnail(user.displayAvatarURL())
        .addFields(
          { name: 'User ID', value: user.id, inline: true },
          { name: 'Email', value: email?.email || c.email || 'Not set', inline: true },
          { name: 'Orders', value: String(orders.length), inline: true },
          { name: 'Blacklisted', value: c.blacklisted ? `Yes — ${c.blacklist_reason || 'No reason'}` : 'No', inline: true },
          { name: 'Notes', value: c.notes || 'None', inline: false }
        );
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    if (sub === 'note') {
      const note = interaction.options.getString('note');
      const existing = Customer.get(guildId, user.id);
      const notes = existing?.notes ? `${existing.notes}\n• ${note}` : `• ${note}`;
      Customer.upsert(guildId, user.id, { notes });
      return interaction.reply({ embeds: [successEmbed('Note Saved', `Note added to ${user}'s profile.`)], ephemeral: true });
    }

    if (sub === 'blacklist') {
      const reason = interaction.options.getString('reason');
      Customer.blacklist(guildId, user.id, reason);
      return interaction.reply({ embeds: [successEmbed('Blacklisted', `${user} has been blacklisted.\nReason: ${reason}`)] });
    }

    if (sub === 'unblacklist') {
      Customer.unblacklist(guildId, user.id);
      return interaction.reply({ embeds: [successEmbed('Removed', `${user} has been removed from the blacklist.`)] });
    }

    if (sub === 'orders') {
      const orders = Order.getByUser(guildId, user.id);
      if (!orders.length) return interaction.reply({ embeds: [infoEmbed('Orders', `${user} has no orders.`)], ephemeral: true });
      const text = orders.slice(0, 15).map(o => `**#${o.id}** ${o.product_name || 'Item'} — \`${o.status}\` — ${o.product_price || 'N/A'}`).join('\n');
      return interaction.reply({ embeds: [infoEmbed(`Orders — ${user.tag}`, text)], ephemeral: true });
    }
  }
};
