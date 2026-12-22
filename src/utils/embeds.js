const { EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

const COLORS = {
  primary: 0x5865F2,
  success: 0x57F287,
  warning: 0xFEE75C,
  danger: 0xED4245,
  info: 0x5865F2,
  dark: 0x2B2D31,
  nexus: 0x7C3AED
};

function ticketEmbed(ticket, category = null, orderOption = null) {
  const embed = new EmbedBuilder()
    .setColor(COLORS.nexus)
    .setTitle(`Ticket #${ticket.id}`)
    .setDescription(ticket.subject || 'Support Ticket')
    .addFields(
      { name: 'Status', value: ticket.status.charAt(0).toUpperCase() + ticket.status.slice(1), inline: true },
      { name: 'Priority', value: ticket.priority || 'Medium', inline: true },
      { name: 'Created', value: `<t:${Math.floor(new Date(ticket.created_at).getTime() / 1000)}:R>`, inline: true }
    )
    .setFooter({ text: 'Nexus Ticket System' })
    .setTimestamp();

  if (category) {
    embed.addFields({ name: 'Category', value: `${category.emoji || ''} ${category.name}`.trim(), inline: true });
  }
  if (ticket.claimed_by) {
    embed.addFields({ name: 'Claimed By', value: `<@${ticket.claimed_by}>`, inline: true });
  }
  if (orderOption) {
    embed.addFields(
      { name: 'Order Item', value: `${orderOption.emoji || ''} **${orderOption.name}**`.trim(), inline: false },
      { name: 'Price', value: orderOption.price, inline: true },
      { name: 'Description', value: orderOption.description || 'N/A', inline: true }
    );
  }
  if (ticket.order_details) {
    embed.addFields({ name: 'Order Details', value: ticket.order_details, inline: false });
  }
  return embed;
}

function panelEmbed(panel, categories = [], orderMenus = []) {
  const embed = new EmbedBuilder()
    .setColor(panel.embed_color ? parseInt(panel.embed_color.replace('#', ''), 16) : COLORS.nexus)
    .setTitle(panel.embed_title || 'Nexus Support')
    .setDescription(panel.embed_description || 'Select a category below to open a support ticket.')
    .setFooter({ text: 'Nexus • Professional Ticket System' })
    .setTimestamp();

  if (panel.embed_thumbnail) embed.setThumbnail(panel.embed_thumbnail);
  if (panel.embed_image) embed.setImage(panel.embed_image);

  if (categories.length > 0) {
    const catList = categories.map(c => `${c.emoji || '•'} **${c.name}** — ${c.description || 'No description'}`).join('\n');
    embed.addFields({ name: 'Available Categories', value: catList.slice(0, 1024) });
  }

  return embed;
}

function createPanelComponents(panel, categories, orderMenus = []) {
  const rows = [];

  // Category select or buttons
  if (categories.length > 0) {
    if (categories.length <= 5) {
      // Use buttons for few categories
      const buttons = categories.slice(0, 5).map(cat =>
        new ButtonBuilder()
          .setCustomId(`ticket_open_${cat.id}`)
          .setLabel(cat.name)
          .setStyle(ButtonStyle.Primary)
          .setEmoji(cat.emoji || null)
      );
      rows.push(new ActionRowBuilder().addComponents(buttons));
    } else {
      // Use select menu
      const select = new StringSelectMenuBuilder()
        .setCustomId(`ticket_category_select_${panel.id}`)
        .setPlaceholder('Select a ticket category...')
        .addOptions(categories.slice(0, 25).map(cat => ({
          label: cat.name,
          description: (cat.description || '').slice(0, 100),
          value: String(cat.id),
          emoji: cat.emoji || undefined
        })));
      rows.push(new ActionRowBuilder().addComponents(select));
    }
  }

  // Order menus
  for (const menu of orderMenus.slice(0, 4)) {
    const options = require('../database/models').OrderOption.getByMenu(menu.id);
    if (options.length === 0) continue;
    const select = new StringSelectMenuBuilder()
      .setCustomId(`order_select_${menu.id}`)
      .setPlaceholder(menu.placeholder || 'Select an item to order...')
      .addOptions(options.slice(0, 25).map(opt => ({
        label: `${opt.name} — ${opt.price}`,
        description: (opt.description || '').slice(0, 100),
        value: String(opt.id),
        emoji: opt.emoji || undefined
      })));
    rows.push(new ActionRowBuilder().addComponents(select));
  }

  return rows;
}

function ticketControlRow(ticket) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`ticket_claim_${ticket.id}`).setLabel('Claim').setStyle(ButtonStyle.Success).setEmoji('✋'),
    new ButtonBuilder().setCustomId(`ticket_close_${ticket.id}`).setLabel('Close').setStyle(ButtonStyle.Danger).setEmoji('🔒'),
    new ButtonBuilder().setCustomId(`ticket_priority_${ticket.id}`).setLabel('Priority').setStyle(ButtonStyle.Secondary).setEmoji('⚡'),
    new ButtonBuilder().setCustomId(`ticket_transcript_${ticket.id}`).setLabel('Transcript').setStyle(ButtonStyle.Secondary).setEmoji('📄')
  );
  return row;
}

function closedTicketRow(ticket) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`ticket_reopen_${ticket.id}`).setLabel('Reopen').setStyle(ButtonStyle.Success).setEmoji('🔓'),
    new ButtonBuilder().setCustomId(`ticket_delete_${ticket.id}`).setLabel('Delete').setStyle(ButtonStyle.Danger).setEmoji('🗑️'),
    new ButtonBuilder().setCustomId(`ticket_transcript_${ticket.id}`).setLabel('Transcript').setStyle(ButtonStyle.Secondary).setEmoji('📄')
  );
}

function successEmbed(title, description) {
  return new EmbedBuilder().setColor(COLORS.success).setTitle(title).setDescription(description).setTimestamp();
}

function errorEmbed(title, description) {
  return new EmbedBuilder().setColor(COLORS.danger).setTitle(title).setDescription(description).setTimestamp();
}

function infoEmbed(title, description) {
  return new EmbedBuilder().setColor(COLORS.info).setTitle(title).setDescription(description).setTimestamp();
}

function logEmbed(action, details, actor) {
  return new EmbedBuilder()
    .setColor(COLORS.dark)
    .setTitle(`📋 ${action}`)
    .setDescription(details)
    .addFields({ name: 'Actor', value: actor ? `<@${actor}>` : 'System', inline: true })
    .setFooter({ text: 'Nexus Logs' })
    .setTimestamp();
}

module.exports = {
  COLORS,
  ticketEmbed,
  panelEmbed,
  createPanelComponents,
  ticketControlRow,
  closedTicketRow,
  successEmbed,
  errorEmbed,
  infoEmbed,
  logEmbed
};
