const { Guild } = require('../database/models');
const { PermissionFlagsBits } = require('discord.js');

function isStaff(member, guildId) {
  if (!member) return false;
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  const staffRoles = Guild.getStaffRoles(guildId);
  const adminRoles = Guild.getAdminRoles(guildId);
  const allStaff = [...new Set([...staffRoles, ...adminRoles])];
  return member.roles.cache.some(r => allStaff.includes(r.id));
}

function isAdmin(member, guildId) {
  if (!member) return false;
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  const adminRoles = Guild.getAdminRoles(guildId);
  return member.roles.cache.some(r => adminRoles.includes(r.id));
}

function canManageTicket(member, ticket, guildId) {
  if (isAdmin(member, guildId)) return true;
  if (isStaff(member, guildId)) return true;
  if (ticket.user_id === member.id) return true;
  return false;
}

module.exports = { isStaff, isAdmin, canManageTicket };
