const { pool } = require('../models/db');
const crypto = require('crypto');
const {
  validateRoomInput,
  hashRoomPassword,
  verifyRoomPassword,
  canCreateIdolRoom,
} = require('../utils/roomSecurity');

const createGroup = async (req, res) => {
  try {
    const { name, description, isPrivate = false, avatarUrl, admins, roomType = 'general', password } = req.body;
    const ownerId = req.userId;

    const validationError = validateRoomInput({ name, roomType, isPrivate, password });
    if (validationError) {
      return res.status(400).json({ message: validationError });
    }
    if (description != null && (typeof description !== 'string' || description.length > 500)) {
      return res.status(400).json({ message: 'Room description must be 500 characters or fewer' });
    }

    const [owners] = await pool.query('SELECT id, role, is_verified FROM users WHERE id = ?', [ownerId]);
    if (!owners.length) {
      return res.status(401).json({ message: 'Akun login tidak tersedia di database Supabase. Silakan daftar atau login ulang.' });
    }
    if (roomType === 'idol' && !canCreateIdolRoom(owners[0])) {
      return res.status(403).json({ message: 'Idol rooms are limited to verified creator accounts' });
    }

    const maxMembers = 3500000;
    const inviteCode = crypto.randomBytes(6).toString('base64url').toUpperCase();
    const passwordHash = password ? await hashRoomPassword(password) : null;
    const [result] = await pool.query(
      'INSERT INTO groups (name, description, avatar_url, owner_id, is_private, room_type, password_hash, invite_code, max_members) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [name.trim(), description?.trim() || null, avatarUrl || null, ownerId, isPrivate, roomType, passwordHash, inviteCode, maxMembers]
    );

    const groupId = result.insertId;
    await pool.query('INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, ?)', [groupId, ownerId, 'owner']);

    const adminIds = Array.isArray(admins)
      ? [...new Set(admins.map(Number).filter(id => Number.isInteger(id) && id !== ownerId))]
      : [];
    for (const adminId of adminIds) {
      const [adminUsers] = await pool.query('SELECT id FROM users WHERE id = ?', [adminId]);
      if (adminUsers.length === 0) continue;
      await pool.query('INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, ?)', [groupId, adminId, 'admin']);
    }

    const [group] = await pool.query('SELECT * FROM groups WHERE id = ?', [groupId]);

    res.status(201).json({
      id: group[0].id,
      name: group[0].name,
      description: group[0].description,
      avatarUrl: group[0].avatar_url,
      ownerId: group[0].owner_id,
      isPrivate: !!group[0].is_private,
      roomType: group[0].room_type || 'general',
      hasPassword: !!group[0].password_hash,
      inviteCode: group[0].invite_code,
      maxMembers: group[0].max_members,
      createdAt: group[0].created_at
    });
  } catch (err) {
    console.error('Create group error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

const getGroup = async (req, res) => {
  try {
    const groupId = Number(req.params.groupId);
    if (!Number.isSafeInteger(groupId) || groupId < 1) return res.status(400).json({ message: 'Invalid room id' });
    const requesterId = req.userId;
    const [rows] = await pool.query(
      `SELECT g.*, u.username as owner_username, u.avatar_url as owner_avatar_url
       FROM groups g
       JOIN users u ON g.owner_id = u.id
       WHERE g.id = ?`,
      [groupId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Group not found' });
    }
    const group = rows[0];
    if (group.is_private && Number(group.owner_id) !== Number(requesterId)) {
      const [members] = await pool.query(
        'SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?',
        [groupId, requesterId]
      );
      if (!members.length) return res.status(403).json({ message: 'Not a member of this private group' });
    }

    res.json({
      id: group.id,
      name: group.name,
      description: group.description,
      avatarUrl: group.avatar_url,
      ownerId: group.owner_id,
      ownerUsername: group.owner_username,
      ownerAvatarUrl: group.owner_avatar_url,
      isPrivate: !!group.is_private,
      roomType: group.room_type || 'general',
      hasPassword: !!group.password_hash,
      inviteCode: group.invite_code,
      maxMembers: group.max_members,
      createdAt: group.created_at,
      updatedAt: group.updated_at
    });
  } catch (err) {
    console.error('Get group error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

const updateGroup = async (req, res) => {
  try {
    const groupId = parseInt(req.params.groupId);
    const requesterId = req.userId;
    const { name, description, avatarUrl } = req.body;

    const [groups] = await pool.query('SELECT owner_id FROM groups WHERE id = ?', [groupId]);
    if (groups.length === 0) {
      return res.status(404).json({ message: 'Group not found' });
    }
    if (groups[0].owner_id !== requesterId) {
      return res.status(403).json({ message: 'Only group owner can update group' });
    }

    const updates = [];
    const params = [];
    if (name !== undefined) { updates.push('name = ?'); params.push(name); }
    if (description !== undefined) { updates.push('description = ?'); params.push(description); }
    if (avatarUrl !== undefined) { updates.push('avatar_url = ?'); params.push(avatarUrl); }
    updates.push('updated_at = CURRENT_TIMESTAMP');

    if (updates.length === 1) {
      return res.json({ message: 'No changes provided' });
    }

    params.push(groupId);
    await pool.query(`UPDATE groups SET ${updates.join(', ')} WHERE id = ?`, params);

    const [rows] = await pool.query('SELECT * FROM groups WHERE id = ?', [groupId]);
    const group = rows[0];

    res.json({
      id: group.id,
      name: group.name,
      description: group.description,
      avatarUrl: group.avatar_url,
      updatedAt: group.updated_at
    });
  } catch (err) {
    console.error('Update group error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

const deleteGroup = async (req, res) => {
  try {
    const groupId = parseInt(req.params.groupId);
    const requesterId = req.userId;

    const [groups] = await pool.query('SELECT owner_id FROM groups WHERE id = ?', [groupId]);
    if (groups.length === 0) {
      return res.status(404).json({ message: 'Group not found' });
    }
    if (groups[0].owner_id !== requesterId) {
      return res.status(403).json({ message: 'Only group owner can delete group' });
    }

    await pool.query('DELETE FROM groups WHERE id = ?', [groupId]);
    res.json({ message: 'Group deleted successfully' });
  } catch (err) {
    console.error('Delete group error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

const listUserGroups = async (req, res) => {
  try {
    const userId = parseInt(req.params.userId);
    if (Number(userId) !== Number(req.userId)) {
      return res.status(403).json({ message: 'Cannot view another user’s groups' });
    }
    const [rows] = await pool.query(
            `SELECT g.*, gm.role, gm.joined_at,
              (SELECT COUNT(*) FROM group_members gm2 WHERE gm2.group_id = g.id) AS member_count,
              (SELECT m.text FROM messages m WHERE m.group_id = g.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
              (SELECT m.created_at FROM messages m WHERE m.group_id = g.id ORDER BY m.created_at DESC LIMIT 1) AS last_message_at
       FROM groups g
       JOIN group_members gm ON g.id = gm.group_id
       WHERE gm.user_id = ?
       ORDER BY gm.joined_at DESC`,
      [userId]
    );

    res.json({
      groups: rows.map(g => ({
        id: g.id,
        name: g.name,
        description: g.description,
        avatarUrl: g.avatar_url,
        ownerId: g.owner_id,
        isPrivate: !!g.is_private,
        roomType: g.room_type || 'general',
        hasPassword: !!g.password_hash,
        inviteCode: g.invite_code,
        maxMembers: g.max_members,
        role: g.role,
        joinedAt: g.joined_at,
        createdAt: g.created_at
      }))
    });
  } catch (err) {
    console.error('List user groups error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

// List groups for authenticated user (GET /api/groups)
const listMyGroups = async (req, res) => {
  try {
    const userId = req.userId;
    const [rows] = await pool.query(
            `SELECT g.*, gm.role, gm.joined_at,
              (SELECT COUNT(*) FROM group_members gm2 WHERE gm2.group_id = g.id) AS member_count,
              (SELECT m.text FROM messages m WHERE m.group_id = g.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
              (SELECT m.created_at FROM messages m WHERE m.group_id = g.id ORDER BY m.created_at DESC LIMIT 1) AS last_message_at
       FROM groups g
       JOIN group_members gm ON g.id = gm.group_id
       WHERE gm.user_id = ?
       ORDER BY gm.joined_at DESC`,
      [userId]
    );

    res.json({
      groups: rows.map(g => ({
        id: g.id,
        name: g.name,
        description: g.description,
        avatarUrl: g.avatar_url,
        ownerId: g.owner_id,
        isPrivate: !!g.is_private,
        roomType: g.room_type || 'general',
        hasPassword: !!g.password_hash,
        inviteCode: g.invite_code,
        maxMembers: g.max_members,
        role: g.role,
        joinedAt: g.joined_at,
        createdAt: g.created_at,
        memberCount: Number(g.member_count) || 0,
        lastMessage: g.last_message || null,
        lastMessageAt: g.last_message_at || null,
        unreadCount: 0
      }))
    });
  } catch (err) {
    console.error('List my groups error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

const joinGroup = async (req, res) => {
  try {
    const groupId = Number(req.params.groupId);
    const userId = req.userId;

    if (!Number.isSafeInteger(groupId) || groupId < 1) return res.status(400).json({ message: 'Invalid room id' });
    const [groups] = await pool.query('SELECT id, max_members, is_private, password_hash FROM groups WHERE id = ?', [groupId]);
    if (groups.length === 0) {
      return res.status(404).json({ message: 'Room not found' });
    }
    const group = groups[0];
    const [existingMembership] = await pool.query(
      'SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?',
      [groupId, userId]
    );
    if (existingMembership.length) return res.status(409).json({ message: 'Already a member' });

    if (group.is_private) {
      if (!group.password_hash || !await verifyRoomPassword(req.body?.password, group.password_hash)) {
        return res.status(403).json({ message: 'Private room password is incorrect or the room requires an invite' });
      }
    }

    const [members] = await pool.query('SELECT COUNT(*) as count FROM group_members WHERE group_id = ?', [groupId]);
    if (Number(members[0].count) >= Number(group.max_members)) {
      return res.status(400).json({ message: 'Room is full' });
    }

    try {
      await pool.query('INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, ?)', [groupId, userId, 'member']);
    } catch (err) {
      if (/unique|duplicate/i.test(err.message)) {
        return res.status(409).json({ message: 'Already a member' });
      }
      throw err;
    }

    res.json({ message: 'Joined room successfully', groupId });
  } catch (err) {
    console.error('Join group error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

const discoverRooms = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT g.id, g.name, g.description, g.avatar_url, g.owner_id, g.room_type,
              g.is_private, g.password_hash, g.created_at,
              COUNT(gm_all.user_id) AS member_count,
              (gm_me.user_id IS NOT NULL) AS is_member
       FROM groups g
       LEFT JOIN group_members gm_all ON gm_all.group_id = g.id
       LEFT JOIN group_members gm_me ON gm_me.group_id = g.id AND gm_me.user_id = ?
       WHERE g.is_private = FALSE
       GROUP BY g.id, gm_me.user_id
       ORDER BY g.created_at DESC
       LIMIT 50`,
      [req.userId]
    );
    res.json({
      rooms: rows.map(room => ({
        id: room.id,
        name: room.name,
        description: room.description,
        avatarUrl: room.avatar_url,
        ownerId: room.owner_id,
        roomType: room.room_type || 'general',
        isPrivate: false,
        hasPassword: !!room.password_hash,
        memberCount: Number(room.member_count) || 0,
        isMember: !!room.is_member,
        createdAt: room.created_at,
      })),
    });
  } catch (err) {
    console.error('Discover rooms error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

const leaveGroup = async (req, res) => {
  try {
    const groupId = parseInt(req.params.groupId);
    const userId = req.userId;

    const [groups] = await pool.query('SELECT owner_id FROM groups WHERE id = ?', [groupId]);
    if (groups.length === 0) {
      return res.status(404).json({ message: 'Group not found' });
    }
    if (groups[0].owner_id === userId) {
      return res.status(400).json({ message: 'Group owner cannot leave. Transfer ownership or delete group.' });
    }

    await pool.query('DELETE FROM group_members WHERE group_id = ? AND user_id = ?', [groupId, userId]);
    res.json({ message: 'Left group successfully' });
  } catch (err) {
    console.error('Leave group error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

const getGroupMembers = async (req, res) => {
  try {
    const groupId = parseInt(req.params.groupId);
    const [access] = await pool.query('SELECT id FROM group_members WHERE group_id = ? AND user_id = ?', [groupId, req.userId]);
    if (access.length === 0) return res.status(403).json({ message: 'Not a member of this group' });
    const [rows] = await pool.query(
      `SELECT gm.*, u.username, u.display_name, u.avatar_url
       FROM group_members gm
       JOIN users u ON gm.user_id = u.id
       WHERE gm.group_id = ?
       ORDER BY CASE gm.role WHEN 'owner' THEN 1 WHEN 'admin' THEN 2 ELSE 3 END, gm.joined_at ASC`,
      [groupId]
    );

    res.json({
      members: rows.map(m => ({
        id: m.id,
        groupId: m.group_id,
        userId: m.user_id,
        username: m.username,
        displayName: m.display_name,
        avatarUrl: m.avatar_url,
        role: m.role,
        joinedAt: m.joined_at
      }))
    });
  } catch (err) {
    console.error('Get group members error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

const addMember = async (req, res) => {
  try {
    const groupId = parseInt(req.params.groupId, 10);
    const userId = parseInt(req.body.userId, 10);
    const [requesters] = await pool.query('SELECT role FROM group_members WHERE group_id = ? AND user_id = ?', [groupId, req.userId]);
    if (!requesters.length || !['owner', 'admin'].includes(requesters[0].role)) return res.status(403).json({ message: 'Hanya owner/admin yang dapat menambahkan anggota' });
    const [groups] = await pool.query('SELECT name, max_members FROM groups WHERE id = ?', [groupId]);
    if (!groups.length) return res.status(404).json({ message: 'Group not found' });
    const [count] = await pool.query('SELECT COUNT(*) AS count FROM group_members WHERE group_id = ?', [groupId]);
    if (Number(count[0].count) >= Number(groups[0].max_members)) return res.status(400).json({ message: 'Group is full' });
    const [users] = await pool.query('SELECT id FROM users WHERE id = ?', [userId]);
    if (!users.length) return res.status(404).json({ message: 'User not found' });
    try {
      await pool.query('INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, ?)', [groupId, userId, 'member']);
    } catch (err) {
      if (/unique|duplicate/i.test(err.message)) return res.status(409).json({ message: 'User is already a member' });
      throw err;
    }
    const { createNotification } = require('../routes/notifications');
    createNotification(userId, req.userId, 'group_invite', `Kamu ditambahkan ke grup "${groups[0].name || 'grup'}"`, { groupId });
    res.status(201).json({ message: 'Member added successfully', userId });
  } catch (err) {
    console.error('Add member error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

const kickMember = async (req, res) => {
  try {
    const groupId = parseInt(req.params.groupId);
    const requesterId = req.userId;
    const userIdToKick = parseInt(req.params.userId);

    const [groups] = await pool.query('SELECT owner_id FROM groups WHERE id = ?', [groupId]);
    if (groups.length === 0) {
      return res.status(404).json({ message: 'Group not found' });
    }

    const [members] = await pool.query('SELECT role FROM group_members WHERE group_id = ? AND user_id = ?', [groupId, requesterId]);
    if (members.length === 0) {
      return res.status(403).json({ message: 'Not a member' });
    }

    const isOwner = groups[0].owner_id === requesterId;
    const isAdmin = members[0].role === 'admin' || members[0].role === 'owner';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Only owner or admin can kick members' });
    }

    if (groups[0].owner_id === userIdToKick) {
      return res.status(400).json({ message: 'Cannot kick group owner' });
    }

    const [target] = await pool.query('SELECT role FROM group_members WHERE group_id = ? AND user_id = ?', [groupId, userIdToKick]);
    if (!target.length) return res.status(404).json({ message: 'Member not found' });
    if (!isOwner && target[0].role === 'admin') return res.status(403).json({ message: 'Only owner can kick an admin' });

    await pool.query('DELETE FROM group_members WHERE group_id = ? AND user_id = ?', [groupId, userIdToKick]);
    res.json({ message: 'Member kicked successfully' });
  } catch (err) {
    console.error('Kick member error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

const changeMemberRole = async (req, res) => {
  try {
    const groupId = parseInt(req.params.groupId);
    const requesterId = req.userId;
    const userId = parseInt(req.params.userId);
    const newRole = req.body.newRole || req.body.role;

    const validRoles = ['owner', 'admin', 'member'];
    if (!validRoles.includes(newRole)) {
      return res.status(400).json({ message: 'Invalid role' });
    }

    const [groups] = await pool.query('SELECT owner_id FROM groups WHERE id = ?', [groupId]);
    if (groups.length === 0) {
      return res.status(404).json({ message: 'Group not found' });
    }
    if (groups[0].owner_id !== requesterId) {
      return res.status(403).json({ message: 'Only group owner can change roles' });
    }

    await pool.query('UPDATE group_members SET role = ? WHERE group_id = ? AND user_id = ?', [newRole, groupId, userId]);
    res.json({ message: 'Member role updated' });
  } catch (err) {
    console.error('Change member role error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

const generateInviteCode = async (req, res) => {
  try {
    const groupId = parseInt(req.params.groupId);
    const ownerId = req.userId;

    const [groups] = await pool.query('SELECT owner_id FROM groups WHERE id = ?', [groupId]);
    if (groups.length === 0) {
      return res.status(404).json({ message: 'Group not found' });
    }
    const [requesters] = await pool.query(
      'SELECT role FROM group_members WHERE group_id = ? AND user_id = ?',
      [groupId, ownerId]
    );
    if (!requesters.length || !['owner', 'admin'].includes(requesters[0].role)) {
      return res.status(403).json({ message: 'Only group owner or admin can generate invite code' });
    }

    const inviteCode = crypto.randomBytes(6).toString('base64url').toUpperCase();
    await pool.query('UPDATE groups SET invite_code = ? WHERE id = ?', [inviteCode, groupId]);

    const [rows] = await pool.query('SELECT invite_code FROM groups WHERE id = ?', [groupId]);
    res.json({ inviteCode: rows[0].invite_code });
  } catch (err) {
    console.error('Generate invite code error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

const joinByInviteCode = async (req, res) => {
  try {
    const { inviteCode } = req.params;
    const userId = req.userId;

    const [groups] = await pool.query('SELECT id, max_members, is_private, password_hash FROM groups WHERE invite_code = ?', [inviteCode]);
    if (groups.length === 0) {
      return res.status(404).json({ message: 'Invalid invite code' });
    }
    const group = groups[0];
    if (group.is_private && group.password_hash) {
      return res.status(403).json({ message: 'This room requires its password; join using the room link instead' });
    }

    const [members] = await pool.query('SELECT COUNT(*) as count FROM group_members WHERE group_id = ?', [group.id]);
    if (members[0].count >= group.max_members) {
      return res.status(400).json({ message: 'Group is full' });
    }

    try {
      await pool.query('INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, ?)', [group.id, userId, 'member']);
    } catch (err) {
      if (/unique|duplicate/i.test(err.message)) {
        return res.status(409).json({ message: 'Already a member' });
      }
      throw err;
    }

    res.json({ message: 'Joined group via invite code', groupId: group.id });
  } catch (err) {
    console.error('Join by invite code error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

module.exports = {
  createGroup, getGroup, updateGroup, deleteGroup, listUserGroups, listMyGroups,
  joinGroup, discoverRooms, leaveGroup, getGroupMembers, addMember, kickMember, changeMemberRole,
  generateInviteCode, joinByInviteCode
};
