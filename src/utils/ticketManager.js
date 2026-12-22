const {
  ChannelType, PermissionFlagsBits, ActionRowBuilder, ButtonBuilder, ButtonStyle
} = require('discord.js');
const {
  Guild, Ticket, TicketCategory, OrderOption, TicketLog, StaffActivity, UserEmail
} = require('../database/models');
const { ticketEmbed, ticketControlRow, successEmbed, errorEmbed, logEmbed } = require('./embeds');
const { notifyUser } = require('./email');
const { generateTranscript } = require('./transcript');
const { sendWebhookAlert } = require('./webhook');

async function createTicket(interaction, categoryId, orderOptionId = null, formData = {}) {
  const guild = interaction.guild;
  const user = interaction.user;
  const guildConfig = Guild.get(guild.id) || Guild.upsert(guild.id);

  // Blacklist check
  const { Customer, Order } = require('../database/models');
  if (Customer.isBlacklisted(guild.id, user.id)) {
    return interaction.reply({
      embeds: [errorEmbed('Blacklisted', 'You are not allowed to open tickets in this server.')],
      ephemeral: true
    });
  }

  // Prevent duplicates
  const openTickets = Ticket.getOpenByUser(guild.id, user.id);
  const maxOpen = guildConfig.max_open_tickets || 1;
  if (openTickets.length >= maxOpen) {
    return interaction.reply({
      embeds: [errorEmbed('Ticket Limit', `You already have ${openTickets.length} open ticket(s). Please close existing ones first.`)],
      ephemeral: true
    });
  }

  let category = categoryId ? TicketCategory.get(categoryId) : null;
  let orderOption = null;
  let orderDetails = null;
  let orderPrice = null;

  if (orderOptionId) {
    orderOption = OrderOption.get(orderOptionId);
    if (orderOption) {
      orderDetails = `${orderOption.emoji || ''} ${orderOption.name} — ${orderOption.description || ''}`.trim();
      orderPrice = orderOption.price;
      // Use linked purchase category if available
      if (!category) {
        const menu = require('../database/models').OrderMenu.get(orderOption.menu_id);
        if (menu && menu.category_id) {
          categoryId = menu.category_id;
          category = TicketCategory.get(categoryId);
        }
      }
    }
  }

  // Fallback: find a purchase category
  if (!category && orderOptionId) {
    const cats = TicketCategory.getByGuild(guild.id);
    category = cats.find(c => c.category_type === 'purchase') || null;
    if (category) categoryId = category.id;
  }

  const parentCategory = category?.category_channel_id || guildConfig.ticket_category_id || null;

  // Create channel
  const channelName = `${guildConfig.ticket_prefix || 'ticket'}-${user.username}`.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 90);

  const permissionOverwrites = [
    { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
    {
      id: user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
        PermissionFlagsBits.EmbedLinks
      ]
    },
    {
      id: interaction.client.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.ManageMessages
      ]
    }
  ];

  // Staff roles
  const staffRoles = Guild.getStaffRoles(guild.id);
  for (const roleId of staffRoles) {
    permissionOverwrites.push({
      id: roleId,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.ManageMessages,
        PermissionFlagsBits.AttachFiles
      ]
    });
  }

  // Category-specific staff
  if (category?.staff_role_ids) {
    try {
      const catStaff = JSON.parse(category.staff_role_ids);
      for (const roleId of catStaff) {
        if (!staffRoles.includes(roleId)) {
          permissionOverwrites.push({
            id: roleId,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory
            ]
          });
        }
      }
    } catch {}
  }

  let channel;
  try {
    channel = await guild.channels.create({
      name: channelName,
      type: ChannelType.GuildText,
      parent: parentCategory || undefined,
      permissionOverwrites,
      topic: `Ticket for ${user.tag} | ID: pending`
    });
  } catch (err) {
    console.error('Failed to create ticket channel:', err);
    return interaction.reply({
      embeds: [errorEmbed('Error', 'Failed to create ticket channel. Check bot permissions.')],
      ephemeral: true
    });
  }

  const ticket = Ticket.create({
    guild_id: guild.id,
    channel_id: channel.id,
    user_id: user.id,
    category_id: categoryId || (category ? category.id : null),
    order_option_id: orderOptionId,
    priority: category?.priority || 'Medium',
    subject: orderOption ? `Order: ${orderOption.name}` : (category ? category.name : 'Support Ticket'),
    form_data: JSON.stringify(formData),
    order_details: orderDetails,
    order_price: orderPrice
  });

  // Create order record for purchase flow
  if (orderOption) {
    Order.create({
      guild_id: guild.id,
      user_id: user.id,
      product_id: null,
      ticket_id: ticket.id,
      product_name: orderOption.name,
      product_price: orderOption.price,
      status: 'pending',
      form_data: JSON.stringify(formData)
    });
    Customer.upsert(guild.id, user.id);
  }

  await channel.setTopic(`Ticket #${ticket.id} for ${user.tag}`);

  // Welcome embed
  const embed = ticketEmbed(ticket, category, orderOption);
  const welcomeText = category?.open_message || guildConfig.welcome_message || 'Thank you for creating a ticket. Staff will assist you shortly.';

  const welcomeEmbed = embed.setDescription(
    `${welcomeText}\n\n` +
    (orderOption
      ? `**You selected:** ${orderOption.emoji || ''} **${orderOption.name}**\n**Price:** ${orderOption.price}\n${orderOption.description || ''}`
      : '')
  );

  const controls = ticketControlRow(ticket);

  await channel.send({
    content: `${user} ${staffRoles.map(r => `<@&${r}>`).join(' ')}`.trim(),
    embeds: [welcomeEmbed],
    components: [controls]
  });

  // Log
  TicketLog.create({
    ticket_id: ticket.id,
    guild_id: guild.id,
    action: 'created',
    actor_id: user.id,
    details: orderOption ? `Order: ${orderOption.name} (${orderOption.price})` : `Category: ${category?.name || 'General'}`
  });

  // DM user
  try {
    await user.send({
      embeds: [successEmbed('Ticket Created', `Your ticket **#${ticket.id}** has been created in **${guild.name}**.\nChannel: ${channel}`)]
    });
  } catch {}

  // Email notify
  await notifyUser(user.id, `Ticket #${ticket.id} Created`, `Your support ticket has been opened in ${guild.name}.`, ticket.id, guild.id);

  // Log channel
  if (guildConfig.log_channel_id) {
    const logCh = guild.channels.cache.get(guildConfig.log_channel_id);
    if (logCh) {
      logCh.send({ embeds: [logEmbed('Ticket Created', `Ticket #${ticket.id} opened by <@${user.id}> in ${channel}${orderOption ? `\nOrder: **${orderOption.name}** (${orderOption.price})` : ''}`, user.id)] }).catch(() => {});
    }
  }

  // Webhook alert
  await sendWebhookAlert(guild.id, 'created', {
    ticket,
    actorId: user.id,
    channelId: channel.id,
    channelName: channel.name,
    guildName: guild.name,
    details: orderOption
      ? `Order: ${orderOption.name} (${orderOption.price})`
      : `Category: ${category?.name || 'General'}`
  });

  if (interaction.replied || interaction.deferred) {
    return interaction.followUp({ embeds: [successEmbed('Ticket Opened', `Your ticket has been created: ${channel}`)], ephemeral: true });
  }
  return interaction.reply({ embeds: [successEmbed('Ticket Opened', `Your ticket has been created: ${channel}`)], ephemeral: true });
}

async function claimTicket(interaction, ticketId) {
  const ticket = Ticket.get(ticketId);
  if (!ticket) return interaction.reply({ embeds: [errorEmbed('Error', 'Ticket not found.')], ephemeral: true });
  if (ticket.status === 'closed') return interaction.reply({ embeds: [errorEmbed('Error', 'This ticket is closed.')], ephemeral: true });
  if (ticket.claimed_by) return interaction.reply({ embeds: [errorEmbed('Already Claimed', `This ticket is claimed by <@${ticket.claimed_by}>.`)], ephemeral: true });

  Ticket.update(ticketId, {
    claimed_by: interaction.user.id,
    claimed_at: new Date().toISOString(),
    status: 'claimed'
  });
  if (!ticket.first_response_at) {
    Ticket.update(ticketId, { first_response_at: new Date().toISOString() });
  }

  StaffActivity.log(ticket.guild_id, interaction.user.id, 'claim', ticketId);
  TicketLog.create({ ticket_id: ticketId, guild_id: ticket.guild_id, action: 'claimed', actor_id: interaction.user.id });

  await interaction.reply({ embeds: [successEmbed('Ticket Claimed', `<@${interaction.user.id}> has claimed this ticket.`)] });

  try {
    const opener = await interaction.client.users.fetch(ticket.user_id);
    await opener.send({ embeds: [successEmbed('Ticket Claimed', `Your ticket **#${ticket.id}** has been claimed by **${interaction.user.tag}**.`)] });
  } catch {}
  await notifyUser(ticket.user_id, `Ticket #${ticket.id} Claimed`, `Your ticket has been claimed by ${interaction.user.tag}.`, ticketId, ticket.guild_id);

  const updated = Ticket.get(ticketId);
  await sendWebhookAlert(ticket.guild_id, 'claimed', {
    ticket: updated,
    actorId: interaction.user.id,
    channelId: interaction.channelId,
    channelName: interaction.channel?.name,
    guildName: interaction.guild?.name
  });
}

async function closeTicket(interaction, ticketId, reason = 'No reason provided') {
  const ticket = Ticket.get(ticketId);
  if (!ticket) return interaction.reply({ embeds: [errorEmbed('Error', 'Ticket not found.')], ephemeral: true });
  if (ticket.status === 'closed') return interaction.reply({ embeds: [errorEmbed('Error', 'Ticket is already closed.')], ephemeral: true });

  Ticket.update(ticketId, {
    status: 'closed',
    closed_by: interaction.user.id,
    closed_at: new Date().toISOString(),
    resolved_at: new Date().toISOString()
  });

  StaffActivity.log(ticket.guild_id, interaction.user.id, 'close', ticketId);
  TicketLog.create({ ticket_id: ticketId, guild_id: ticket.guild_id, action: 'closed', actor_id: interaction.user.id, details: reason });

  const channel = interaction.channel;
  const { closedTicketRow } = require('./embeds');

  await interaction.reply({
    embeds: [successEmbed('Ticket Closed', `This ticket has been closed by <@${interaction.user.id}>.\nReason: ${reason}`)],
    components: [closedTicketRow(ticket)]
  });

  // Lock channel for regular users
  try {
    await channel.permissionOverwrites.edit(ticket.user_id, { SendMessages: false });
  } catch {}

  // Generate transcript
  let transcriptFiles = null;
  try {
    const result = await generateTranscript(channel, ticket);
    transcriptFiles = [result.textFile, result.htmlFile];
  } catch (e) {
    console.error('Transcript error:', e);
  }

  // Send to log / transcript channel
  const guildConfig = Guild.get(ticket.guild_id);
  if (guildConfig?.transcript_channel_id) {
    const tCh = interaction.guild.channels.cache.get(guildConfig.transcript_channel_id);
    if (tCh && transcriptFiles) {
      await tCh.send({
        embeds: [logEmbed('Ticket Closed', `Ticket #${ticket.id} closed by <@${interaction.user.id}>\nReason: ${reason}`, interaction.user.id)],
        files: transcriptFiles
      }).catch(() => {});
    }
  }

  try {
    const opener = await interaction.client.users.fetch(ticket.user_id);
    await opener.send({
      embeds: [successEmbed('Ticket Closed', `Your ticket **#${ticket.id}** in **${interaction.guild.name}** has been closed.\nReason: ${reason}`)],
      files: transcriptFiles || []
    });
  } catch {}
  await notifyUser(ticket.user_id, `Ticket #${ticket.id} Closed`, `Your ticket has been closed. Reason: ${reason}`, ticketId, ticket.guild_id);

  const closedTicket = Ticket.get(ticketId);
  await sendWebhookAlert(ticket.guild_id, 'closed', {
    ticket: closedTicket,
    actorId: interaction.user.id,
    channelId: interaction.channelId,
    channelName: interaction.channel?.name,
    guildName: interaction.guild?.name,
    details: reason
  });
}

async function reopenTicket(interaction, ticketId) {
  const ticket = Ticket.get(ticketId);
  if (!ticket) return interaction.reply({ embeds: [errorEmbed('Error', 'Ticket not found.')], ephemeral: true });
  if (ticket.status !== 'closed') return interaction.reply({ embeds: [errorEmbed('Error', 'Ticket is not closed.')], ephemeral: true });

  Ticket.update(ticketId, {
    status: ticket.claimed_by ? 'claimed' : 'open',
    reopened_by: interaction.user.id,
    reopened_at: new Date().toISOString(),
    closed_by: null,
    closed_at: null
  });

  TicketLog.create({ ticket_id: ticketId, guild_id: ticket.guild_id, action: 'reopened', actor_id: interaction.user.id });
  StaffActivity.log(ticket.guild_id, interaction.user.id, 'reopen', ticketId);

  try {
    await interaction.channel.permissionOverwrites.edit(ticket.user_id, { SendMessages: true });
  } catch {}

  await interaction.reply({
    embeds: [successEmbed('Ticket Reopened', `This ticket has been reopened by <@${interaction.user.id}>.`)],
    components: [ticketControlRow(ticket)]
  });

  const reopened = Ticket.get(ticketId);
  await sendWebhookAlert(ticket.guild_id, 'reopened', {
    ticket: reopened,
    actorId: interaction.user.id,
    channelId: interaction.channelId,
    channelName: interaction.channel?.name,
    guildName: interaction.guild?.name
  });
}

async function deleteTicket(interaction, ticketId) {
  const ticket = Ticket.get(ticketId);
  if (!ticket) return interaction.reply({ embeds: [errorEmbed('Error', 'Ticket not found.')], ephemeral: true });

  // Final transcript
  try {
    await generateTranscript(interaction.channel, ticket);
  } catch {}

  Ticket.update(ticketId, { status: 'deleted' });
  TicketLog.create({ ticket_id: ticketId, guild_id: ticket.guild_id, action: 'deleted', actor_id: interaction.user.id });

  const deleted = Ticket.get(ticketId);
  await sendWebhookAlert(ticket.guild_id, 'deleted', {
    ticket: deleted,
    actorId: interaction.user.id,
    channelId: interaction.channelId,
    channelName: interaction.channel?.name,
    guildName: interaction.guild?.name
  });

  await interaction.reply({ embeds: [successEmbed('Deleting', 'This ticket channel will be deleted in 5 seconds...')] });

  setTimeout(async () => {
    try {
      await interaction.channel.delete(`Ticket #${ticketId} deleted by ${interaction.user.tag}`);
    } catch {}
  }, 5000);
}

module.exports = {
  createTicket,
  claimTicket,
  closeTicket,
  reopenTicket,
  deleteTicket
};
