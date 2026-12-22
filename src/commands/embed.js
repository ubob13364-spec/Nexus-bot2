const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { CustomEmbed } = require('../database/models');
const { isStaff } = require('../utils/permissions');
const { errorEmbed, successEmbed, infoEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('embed')
    .setDescription('Custom embed tools')
    .addSubcommand(s => s.setName('create').setDescription('Save a custom embed template')
      .addStringOption(o => o.setName('name').setDescription('Template name').setRequired(true))
      .addStringOption(o => o.setName('title').setDescription('Title').setRequired(false))
      .addStringOption(o => o.setName('description').setDescription('Description').setRequired(false))
      .addStringOption(o => o.setName('color').setDescription('Hex color').setRequired(false))
      .addStringOption(o => o.setName('footer').setDescription('Footer').setRequired(false))
      .addStringOption(o => o.setName('image').setDescription('Image URL').setRequired(false)))
    .addSubcommand(s => s.setName('send').setDescription('Send a saved embed')
      .addStringOption(o => o.setName('name').setDescription('Template name').setRequired(true))
      .addChannelOption(o => o.setName('channel').setDescription('Channel')))
    .addSubcommand(s => s.setName('list').setDescription('List saved embeds'))
    .addSubcommand(s => s.setName('delete').setDescription('Delete a saved embed')
      .addStringOption(o => o.setName('name').setDescription('Template name').setRequired(true)))
    .addSubcommand(s => s.setName('quick').setDescription('Send a one-off embed')
      .addStringOption(o => o.setName('title').setDescription('Title').setRequired(true))
      .addStringOption(o => o.setName('description').setDescription('Description').setRequired(true))
      .addStringOption(o => o.setName('color').setDescription('Hex color').setRequired(false))),

  async execute(interaction) {
    if (!isStaff(interaction.member, interaction.guildId) && !interaction.member.permissions.has(PermissionFlagsBits.ManageMessages)) {
      return interaction.reply({ embeds: [errorEmbed('Denied', 'Insufficient permissions.')], ephemeral: true });
    }
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId;

    if (sub === 'create') {
      const name = interaction.options.getString('name');
      CustomEmbed.create({
        guild_id: guildId,
        name,
        title: interaction.options.getString('title'),
        description: interaction.options.getString('description'),
        color: interaction.options.getString('color') || '#7C3AED',
        footer: interaction.options.getString('footer'),
        image_url: interaction.options.getString('image')
      });
      return interaction.reply({ embeds: [successEmbed('Saved', `Embed template **${name}** saved.`)], ephemeral: true });
    }

    if (sub === 'list') {
      const list = CustomEmbed.getByGuild(guildId);
      if (!list.length) return interaction.reply({ embeds: [infoEmbed('Embeds', 'No saved embeds.')], ephemeral: true });
      return interaction.reply({ embeds: [infoEmbed('Saved Embeds', list.map(e => `• **${e.name}**`).join('\n'))], ephemeral: true });
    }

    if (sub === 'delete') {
      const name = interaction.options.getString('name');
      const list = CustomEmbed.getByGuild(guildId);
      const found = list.find(e => e.name.toLowerCase() === name.toLowerCase());
      if (!found) return interaction.reply({ embeds: [errorEmbed('Not Found', 'Template not found.')], ephemeral: true });
      CustomEmbed.delete(found.id);
      return interaction.reply({ embeds: [successEmbed('Deleted', `Template **${name}** deleted.`)], ephemeral: true });
    }

    if (sub === 'send') {
      const name = interaction.options.getString('name');
      const channel = interaction.options.getChannel('channel') || interaction.channel;
      const list = CustomEmbed.getByGuild(guildId);
      const found = list.find(e => e.name.toLowerCase() === name.toLowerCase());
      if (!found) return interaction.reply({ embeds: [errorEmbed('Not Found', 'Template not found.')], ephemeral: true });
      const color = found.color ? parseInt(found.color.replace('#', ''), 16) : 0x7C3AED;
      const embed = new EmbedBuilder().setColor(color);
      if (found.title) embed.setTitle(found.title);
      if (found.description) embed.setDescription(found.description);
      if (found.footer) embed.setFooter({ text: found.footer });
      if (found.image_url) embed.setImage(found.image_url);
      if (found.thumbnail_url) embed.setThumbnail(found.thumbnail_url);
      await channel.send({ embeds: [embed] });
      return interaction.reply({ embeds: [successEmbed('Sent', `Embed sent to ${channel}.`)], ephemeral: true });
    }

    if (sub === 'quick') {
      const title = interaction.options.getString('title');
      const description = interaction.options.getString('description');
      const colorStr = interaction.options.getString('color') || '#7C3AED';
      const color = parseInt(colorStr.replace('#', ''), 16) || 0x7C3AED;
      await interaction.channel.send({ embeds: [new EmbedBuilder().setColor(color).setTitle(title).setDescription(description)] });
      return interaction.reply({ embeds: [successEmbed('Sent', 'Embed posted.')], ephemeral: true });
    }
  }
};
