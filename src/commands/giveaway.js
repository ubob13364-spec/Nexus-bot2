const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const ms = require('ms');
const { Giveaway } = require('../database/models');
const { isStaff } = require('../utils/permissions');
const { errorEmbed, successEmbed } = require('../utils/embeds');
const { COLORS } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('giveaway')
    .setDescription('Create or end a giveaway')
    .addSubcommand(s => s.setName('start').setDescription('Start a giveaway')
      .addStringOption(o => o.setName('prize').setDescription('Prize').setRequired(true))
      .addStringOption(o => o.setName('duration').setDescription('Duration (e.g. 1h, 1d)').setRequired(true))
      .addIntegerOption(o => o.setName('winners').setDescription('Number of winners').setMinValue(1).setMaxValue(20))
      .addChannelOption(o => o.setName('channel').setDescription('Channel')))
    .addSubcommand(s => s.setName('end').setDescription('End a giveaway early')
      .addIntegerOption(o => o.setName('id').setDescription('Giveaway ID').setRequired(true))),

  async execute(interaction) {
    if (!isStaff(interaction.member, interaction.guildId)) {
      return interaction.reply({ embeds: [errorEmbed('Denied', 'Only staff can manage giveaways.')], ephemeral: true });
    }
    const sub = interaction.options.getSubcommand();

    if (sub === 'start') {
      const prize = interaction.options.getString('prize');
      const durationStr = interaction.options.getString('duration');
      const winners = interaction.options.getInteger('winners') || 1;
      const channel = interaction.options.getChannel('channel') || interaction.channel;
      const duration = ms(durationStr);
      if (!duration || duration < 10000) {
        return interaction.reply({ embeds: [errorEmbed('Invalid', 'Duration too short or invalid.')], ephemeral: true });
      }
      const endsAt = new Date(Date.now() + duration).toISOString();

      const embed = new EmbedBuilder()
        .setColor(COLORS.nexus)
        .setTitle('🎉 Giveaway')
        .setDescription(`**Prize:** ${prize}\n**Winners:** ${winners}\n**Ends:** <t:${Math.floor(new Date(endsAt).getTime() / 1000)}:R>\n\nClick **Enter** to participate!`)
        .setFooter({ text: `Hosted by ${interaction.user.tag} • Nexus` })
        .setTimestamp(new Date(endsAt));

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('giveaway_enter').setLabel('Enter').setStyle(ButtonStyle.Primary).setEmoji('🎉')
      );

      const msg = await channel.send({ embeds: [embed], components: [row] });
      const g = Giveaway.create({
        guild_id: interaction.guildId,
        channel_id: channel.id,
        message_id: msg.id,
        prize,
        winners_count: winners,
        ends_at: endsAt,
        host_id: interaction.user.id
      });
      // Store giveaway id on button via message edit with custom id
      const row2 = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`giveaway_enter_${g.id}`).setLabel('Enter').setStyle(ButtonStyle.Primary).setEmoji('🎉')
      );
      await msg.edit({ components: [row2] });

      return interaction.reply({ embeds: [successEmbed('Giveaway Started', `Giveaway **#${g.id}** for **${prize}** in ${channel}.`)], ephemeral: true });
    }

    if (sub === 'end') {
      const id = interaction.options.getInteger('id');
      const g = Giveaway.get(id);
      if (!g || g.guild_id !== interaction.guildId || g.ended) {
        return interaction.reply({ embeds: [errorEmbed('Not Found', 'Active giveaway not found.')], ephemeral: true });
      }
      await endGiveaway(interaction.client, g);
      return interaction.reply({ embeds: [successEmbed('Ended', `Giveaway #${id} has been ended.`)], ephemeral: true });
    }
  }
};

async function endGiveaway(client, g) {
  if (g.ended) return;
  Giveaway.update(g.id, { ended: 1 });

  try {
    const channel = await client.channels.fetch(g.channel_id).catch(() => null);
    if (!channel) return;
    const msg = await channel.messages.fetch(g.message_id).catch(() => null);
    if (!msg) return;

    // Collect entrants from button clickers stored in reactions alternative: parse from DB votes-like
    // We store entrants in winner_ids field temporarily as entrants before end - use a simple approach:
    // Get users who reacted if any, else from interaction store. For simplicity use message component collectors state
    // Entrants are stored when they click - we'll use a JSON in details. For this implementation:
    const entrants = [];
    try {
      const stored = JSON.parse(g.winner_ids || '[]');
      // before end, winner_ids holds entrant ids if we stored them that way
      if (Array.isArray(stored) && stored.length && !g.ended) entrants.push(...stored);
    } catch {}

    // Fallback: fetch reaction users on 🎉 if present
    if (entrants.length === 0 && msg.reactions.cache.size) {
      const reaction = msg.reactions.cache.first();
      if (reaction) {
        const users = await reaction.users.fetch();
        users.filter(u => !u.bot).forEach(u => entrants.push(u.id));
      }
    }

    let winners = [];
    if (entrants.length === 0) {
      await msg.edit({
        embeds: [new EmbedBuilder().setColor(COLORS.danger).setTitle('🎉 Giveaway Ended').setDescription(`**Prize:** ${g.prize}\n\nNo valid entries.`)],
        components: []
      });
      return;
    }

    const pool = [...new Set(entrants)];
    const count = Math.min(g.winners_count, pool.length);
    for (let i = 0; i < count; i++) {
      const idx = Math.floor(Math.random() * pool.length);
      winners.push(pool.splice(idx, 1)[0]);
    }

    Giveaway.update(g.id, { winner_ids: JSON.stringify(winners), ended: 1 });

    await msg.edit({
      embeds: [new EmbedBuilder()
        .setColor(COLORS.success)
        .setTitle('🎉 Giveaway Ended')
        .setDescription(`**Prize:** ${g.prize}\n**Winners:** ${winners.map(id => `<@${id}>`).join(', ')}`)
        .setFooter({ text: 'Nexus Giveaways' })],
      components: []
    });
    await channel.send({ content: `Congratulations ${winners.map(id => `<@${id}>`).join(', ')}! You won **${g.prize}**!` });
  } catch (e) {
    console.error('[Giveaway] End error:', e.message);
  }
}

module.exports.endGiveaway = endGiveaway;
