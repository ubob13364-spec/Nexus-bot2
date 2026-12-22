const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { StaffMember, StaffWarning, StaffLeave, StaffActivity, Guild } = require('../database/models');
const { isAdmin, isStaff } = require('../utils/permissions');
const { errorEmbed, successEmbed, infoEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('staff')
    .setDescription('Staff management')
    .addSubcommand(s => s.setName('hire').setDescription('Hire a staff member')
      .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))
      .addStringOption(o => o.setName('title').setDescription('Role title').setRequired(false)))
    .addSubcommand(s => s.setName('fire').setDescription('Remove a staff member')
      .addUserOption(o => o.setName('user').setDescription('User').setRequired(true)))
    .addSubcommand(s => s.setName('list').setDescription('List active staff'))
    .addSubcommand(s => s.setName('warn').setDescription('Issue a staff warning/strike')
      .addUserOption(o => o.setName('user').setDescription('Staff member').setRequired(true))
      .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true)))
    .addSubcommand(s => s.setName('strikes').setDescription('View staff strikes')
      .addUserOption(o => o.setName('user').setDescription('Staff member').setRequired(true)))
    .addSubcommand(s => s.setName('leave').setDescription('Request leave')
      .addStringOption(o => o.setName('start').setDescription('Start date (YYYY-MM-DD)').setRequired(true))
      .addStringOption(o => o.setName('end').setDescription('End date (YYYY-MM-DD)').setRequired(true))
      .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(false)))
    .addSubcommand(s => s.setName('leave-review').setDescription('Approve/deny leave request')
      .addIntegerOption(o => o.setName('id').setDescription('Leave request ID').setRequired(true))
      .addStringOption(o => o.setName('decision').setDescription('Decision').setRequired(true).addChoices(
        { name: 'Approve', value: 'approved' },
        { name: 'Deny', value: 'denied' }
      )))
    .addSubcommand(s => s.setName('stats').setDescription('View staff performance')
      .addUserOption(o => o.setName('user').setDescription('Staff member').setRequired(false))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId;

    if (['hire', 'fire', 'warn', 'leave-review'].includes(sub)) {
      if (!isAdmin(interaction.member, guildId) && !interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
        return interaction.reply({ embeds: [errorEmbed('Denied', 'Only administrators can do this.')], ephemeral: true });
      }
    }

    if (sub === 'hire') {
      const user = interaction.options.getUser('user');
      const title = interaction.options.getString('title') || 'Staff';
      StaffMember.hire(guildId, user.id, interaction.user.id, title);
      // Add staff role if configured
      const config = Guild.get(guildId);
      try {
        const roles = JSON.parse(config?.staff_role_ids || '[]');
        const member = await interaction.guild.members.fetch(user.id);
        for (const rid of roles) {
          await member.roles.add(rid).catch(() => {});
        }
      } catch {}
      return interaction.reply({ embeds: [successEmbed('Hired', `${user} has been hired as **${title}**.`)] });
    }

    if (sub === 'fire') {
      const user = interaction.options.getUser('user');
      StaffMember.fire(guildId, user.id);
      return interaction.reply({ embeds: [successEmbed('Removed', `${user} is no longer active staff.`)] });
    }

    if (sub === 'list') {
      const list = StaffMember.getActive(guildId);
      if (!list.length) return interaction.reply({ embeds: [infoEmbed('Staff', 'No active staff recorded.')], ephemeral: true });
      const text = list.map(s => `<@${s.user_id}> — **${s.role_title}** • Strikes: ${s.strikes} • Hired <t:${Math.floor(new Date(s.hired_at).getTime() / 1000)}:D>`).join('\n');
      return interaction.reply({ embeds: [infoEmbed('Active Staff', text)], ephemeral: true });
    }

    if (sub === 'warn') {
      const user = interaction.options.getUser('user');
      const reason = interaction.options.getString('reason');
      StaffWarning.create(guildId, user.id, interaction.user.id, reason);
      const member = StaffMember.get(guildId, user.id);
      return interaction.reply({ embeds: [successEmbed('Staff Warning', `${user} received a strike.\nReason: ${reason}\nTotal strikes: **${member?.strikes || 1}**`)] });
    }

    if (sub === 'strikes') {
      const user = interaction.options.getUser('user');
      const warnings = StaffWarning.getByUser(guildId, user.id);
      const member = StaffMember.get(guildId, user.id);
      if (!warnings.length) return interaction.reply({ embeds: [infoEmbed('Strikes', `${user} has no staff warnings.`)], ephemeral: true });
      const text = warnings.map((w, i) => `**${i + 1}.** ${w.reason} — <@${w.issuer_id}>`).join('\n');
      return interaction.reply({ embeds: [infoEmbed(`Staff Strikes — ${user.tag}`, `${text}\n\nTotal: **${member?.strikes || warnings.length}**`)], ephemeral: true });
    }

    if (sub === 'leave') {
      if (!isStaff(interaction.member, guildId)) {
        return interaction.reply({ embeds: [errorEmbed('Denied', 'Only staff can request leave.')], ephemeral: true });
      }
      const start = interaction.options.getString('start');
      const end = interaction.options.getString('end');
      const reason = interaction.options.getString('reason');
      const req = StaffLeave.create({ guild_id: guildId, user_id: interaction.user.id, start_date: start, end_date: end, reason });
      return interaction.reply({ embeds: [successEmbed('Leave Requested', `Leave request **#${req.id}** submitted (${start} → ${end}). Awaiting review.`)] });
    }

    if (sub === 'leave-review') {
      const id = interaction.options.getInteger('id');
      const decision = interaction.options.getString('decision');
      StaffLeave.review(id, decision, interaction.user.id);
      return interaction.reply({ embeds: [successEmbed('Leave Reviewed', `Leave request #${id} marked as **${decision}**.`)] });
    }

    if (sub === 'stats') {
      const user = interaction.options.getUser('user') || interaction.user;
      const stats = StaffActivity.getUserStats(guildId, user.id);
      if (!stats.length) return interaction.reply({ embeds: [infoEmbed('Stats', `No activity recorded for ${user}.`)], ephemeral: true });
      const text = stats.map(s => `**${s.action}:** ${s.count}`).join('\n');
      return interaction.reply({ embeds: [infoEmbed(`Staff Stats — ${user.tag}`, text)], ephemeral: true });
    }
  }
};
