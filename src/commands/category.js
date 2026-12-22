const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { TicketCategory, TicketPanel } = require('../database/models');
const { isAdmin } = require('../utils/permissions');
const { errorEmbed, successEmbed, infoEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('category')
    .setDescription('Manage ticket categories')
    .addSubcommand(s => s.setName('add')
      .setDescription('Add a ticket category')
      .addStringOption(o => o.setName('name').setDescription('Category name').setRequired(true))
      .addStringOption(o => o.setName('type').setDescription('Type').setRequired(false)
        .addChoices(
          { name: 'General Support', value: 'support' },
          { name: 'Purchase Support', value: 'purchase' },
          { name: 'Billing', value: 'billing' },
          { name: 'Partnerships', value: 'partnership' },
          { name: 'Reports', value: 'report' },
          { name: 'Custom', value: 'custom' }
        ))
      .addStringOption(o => o.setName('description').setDescription('Description'))
      .addStringOption(o => o.setName('emoji').setDescription('Emoji'))
      .addStringOption(o => o.setName('priority').setDescription('Default priority')
        .addChoices(
          { name: 'Low', value: 'Low' },
          { name: 'Medium', value: 'Medium' },
          { name: 'High', value: 'High' },
          { name: 'Urgent', value: 'Urgent' }
        ))
      .addIntegerOption(o => o.setName('panel_id').setDescription('Panel ID'))
      .addChannelOption(o => o.setName('discord_category').setDescription('Discord category for tickets').addChannelTypes(ChannelType.GuildCategory)))
    .addSubcommand(s => s.setName('edit')
      .setDescription('Edit a ticket category')
      .addIntegerOption(o => o.setName('id').setDescription('Category ID').setRequired(true))
      .addStringOption(o => o.setName('name').setDescription('New name'))
      .addStringOption(o => o.setName('description').setDescription('New description'))
      .addStringOption(o => o.setName('emoji').setDescription('New emoji'))
      .addStringOption(o => o.setName('priority').setDescription('Priority')
        .addChoices(
          { name: 'Low', value: 'Low' },
          { name: 'Medium', value: 'Medium' },
          { name: 'High', value: 'High' },
          { name: 'Urgent', value: 'Urgent' }
        )))
    .addSubcommand(s => s.setName('remove')
      .setDescription('Remove a ticket category')
      .addIntegerOption(o => o.setName('id').setDescription('Category ID').setRequired(true)))
    .addSubcommand(s => s.setName('list')
      .setDescription('List ticket categories')),

  async execute(interaction) {
    if (!isAdmin(interaction.member, interaction.guildId) && !interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({ embeds: [errorEmbed('Denied', 'Only administrators can manage categories.')], ephemeral: true });
    }
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId;

    if (sub === 'add') {
      const panels = TicketPanel.getByGuild(guildId);
      const panelId = interaction.options.getInteger('panel_id') || (panels[0] && panels[0].id) || null;
      const discordCat = interaction.options.getChannel('discord_category');
      const cat = TicketCategory.create({
        guild_id: guildId,
        panel_id: panelId,
        name: interaction.options.getString('name'),
        description: interaction.options.getString('description'),
        emoji: interaction.options.getString('emoji'),
        category_type: interaction.options.getString('type') || 'support',
        priority: interaction.options.getString('priority') || 'Medium',
        category_channel_id: discordCat?.id || null
      });
      return interaction.reply({
        embeds: [successEmbed('Category Added', `**#${cat.id}** ${cat.emoji || ''} **${cat.name}** (${cat.category_type})\nRe-send panel with \`/ticket panel\` to show it.`)],
        ephemeral: true
      });
    }

    if (sub === 'edit') {
      const id = interaction.options.getInteger('id');
      const cat = TicketCategory.get(id);
      if (!cat || cat.guild_id !== guildId) {
        return interaction.reply({ embeds: [errorEmbed('Not Found', 'Category not found.')], ephemeral: true });
      }
      const data = {};
      for (const key of ['name', 'description', 'emoji', 'priority']) {
        const v = interaction.options.getString(key);
        if (v !== null) data[key] = v;
      }
      TicketCategory.update(id, data);
      return interaction.reply({ embeds: [successEmbed('Updated', `Category **#${id}** updated.`)], ephemeral: true });
    }

    if (sub === 'remove') {
      const id = interaction.options.getInteger('id');
      const cat = TicketCategory.get(id);
      if (!cat || cat.guild_id !== guildId) {
        return interaction.reply({ embeds: [errorEmbed('Not Found', 'Category not found.')], ephemeral: true });
      }
      TicketCategory.delete(id);
      return interaction.reply({ embeds: [successEmbed('Removed', `Category **#${id}** removed.`)], ephemeral: true });
    }

    if (sub === 'list') {
      const cats = TicketCategory.getByGuild(guildId);
      if (!cats.length) {
        return interaction.reply({ embeds: [infoEmbed('Categories', 'None yet. Use `/category add` or `/ticket setup`.')], ephemeral: true });
      }
      const text = cats.map(c => `**#${c.id}** ${c.emoji || '•'} ${c.name} — \`${c.category_type}\` • Priority: ${c.priority}`).join('\n');
      return interaction.reply({ embeds: [infoEmbed('Ticket Categories', text)], ephemeral: true });
    }
  }
};
