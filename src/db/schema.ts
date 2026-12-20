import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    username: text('username').notNull().unique(),
    fullName: text('full_name').notNull(),
    bio: text('bio').default('').notNull(),
    avatarUrl: text('avatar_url').default('').notNull(),
    website: text('website').default('').notNull(),
    phone: text('phone').default('').notNull(),
    birthYear: integer('birth_year'),
    birthMonth: integer('birth_month'),
    birthDay: integer('birth_day'),
    gender: text('gender').default('').notNull(),
    country: text('country').default('').notNull(),
    passwordHash: text('password_hash').default('').notNull(),
    onboardingCompleted: boolean('onboarding_completed').default(false).notNull(),
    usernameChangedAt: timestamp('username_changed_at'),
    isPrivate: boolean('is_private').default(false).notNull(),
    isAdmin: boolean('is_admin').default(false).notNull(),
    isSuspended: boolean('is_suspended').default(false).notNull(),
    isVerified: boolean('is_verified').default(false).notNull(),
    showProfileViews: boolean('show_profile_views').default(true).notNull(),
    showActivityStatus: boolean('show_activity_status').default(true).notNull(),
    messagePermission: text('message_permission').default('everyone').notNull(),
    commentPermission: text('comment_permission').default('everyone').notNull(),
    storyPrivacy: text('story_privacy').default('everyone').notNull(),
    archiveStories: boolean('archive_stories').default(true).notNull(),
    language: text('language').default('tg').notNull(),
    theme: text('theme').default('dark').notNull(),
    neonEffects: boolean('neon_effects').default(true).notNull(),
    animationsEnabled: boolean('animations_enabled').default(true).notNull(),
    fontSize: text('font_size').default('md').notNull(),
    notifyLikes: boolean('notify_likes').default(true).notNull(),
    notifyComments: boolean('notify_comments').default(true).notNull(),
    notifyMessages: boolean('notify_messages').default(true).notNull(),
    notifyFollowers: boolean('notify_followers').default(true).notNull(),
    notifyMentions: boolean('notify_mentions').default(true).notNull(),
    notifyReposts: boolean('notify_reposts').default(true).notNull(),
    notifyMilestones: boolean('notify_milestones').default(true).notNull(),
    twoFactorEnabled: boolean('two_factor_enabled').default(false).notNull(),
    allowMentions: text('allow_mentions').default('everyone').notNull(),
    pushNotifications: boolean('push_notifications').default(true).notNull(),
    videoQuality: text('video_quality').default('auto').notNull(),
    aiEnabled: boolean('ai_enabled').default(true).notNull(),
    aiLanguage: text('ai_language').default('tg').notNull(),
    coinsBalance: integer('coins_balance').default(0).notNull(),
    lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => ({
    usernameIdx: index('users_username_idx').on(t.username),
    uidIdx: index('users_uid_idx').on(t.uid),
  }),
);

export const follows = pgTable(
  'follows',
  {
    id: serial('id').primaryKey(),
    followerId: integer('follower_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    followingId: integer('following_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    uniqueFollow: uniqueIndex('follows_pair_unique').on(t.followerId, t.followingId),
    followingIdx: index('follows_following_idx').on(t.followingId),
  }),
);

export const followRequests = pgTable(
  'follow_requests',
  {
    id: serial('id').primaryKey(),
    requesterId: integer('requester_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    targetId: integer('target_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    status: text('status').default('pending').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => ({
    uniqueReq: uniqueIndex('follow_req_pair_unique').on(t.requesterId, t.targetId),
  }),
);

export const mediaFiles = pgTable('media_files', {
  id: serial('id').primaryKey(),
  ownerId: integer('owner_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  storagePath: text('storage_path').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const posts = pgTable(
  'posts',
  {
    id: serial('id').primaryKey(),
    authorId: integer('author_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    kind: text('kind').default('clip').notNull(), // 'clip' | 'video' | 'image' | 'text'
    caption: text('caption').default('').notNull(),
    mediaUrl: text('media_url').default('').notNull(),
    coverUrl: text('cover_url').default('').notNull(),
    mediaUrls: jsonb('media_urls').$type<string[]>().default([]).notNull(),
    filterName: text('filter_name').default('normal').notNull(),
    audioTitle: text('audio_title').default('').notNull(),
    audioUrl: text('audio_url').default('').notNull(),
    audioCoverUrl: text('audio_cover_url').default('').notNull(),
    location: text('location').default('').notNull(),
    category: text('category').default('general').notNull(),
    audience: text('audience').default('public').notNull(), // 'public' | 'followers' | 'private'
    quality: text('quality').default('1080p').notNull(),
    durationSec: real('duration_sec').default(0).notNull(),
    commentsEnabled: boolean('comments_enabled').default(true).notNull(),
    hideLikes: boolean('hide_likes').default(false).notNull(),
    hideShares: boolean('hide_shares').default(false).notNull(),
    effectName: text('effect_name').default('none').notNull(),
    speedRate: real('speed_rate').default(1).notNull(),
    trimStartSec: real('trim_start_sec').default(0).notNull(),
    trimEndSec: real('trim_end_sec').default(0).notNull(),
    origVolume: integer('orig_volume').default(100).notNull(),
    musicVolume: integer('music_volume').default(80).notNull(),
    voiceVolume: integer('voice_volume').default(100).notNull(),
    voiceUrl: text('voice_url').default('').notNull(),
    textOverlays: jsonb('text_overlays')
      .$type<Array<{ id: string; text: string; font: string; color: string; bg: string; size: number; x: number; y: number }>>()
      .default([])
      .notNull(),
    stickers: jsonb('stickers')
      .$type<Array<{ id: string; content: string; x: number; y: number; size: number; rotate: number }>>()
      .default([])
      .notNull(),
    moderationStatus: text('moderation_status').default('approved').notNull(), // 'pending' | 'approved' | 'rejected'
    moderationReason: text('moderation_reason').default('').notNull(),
    moderationReadyAt: timestamp('moderation_ready_at'),
    moderationFrames: jsonb('moderation_frames').$type<string[]>().default([]).notNull(),
    isTrialReel: boolean('is_trial_reel').default(false).notNull(),
    saveToDevice: boolean('save_to_device').default(true).notNull(),
    hashtags: jsonb('hashtags').$type<string[]>().default([]).notNull(),
    tags: jsonb('tags').$type<string[]>().default([]).notNull(),
    viewsCount: integer('views_count').default(0).notNull(),
    likesCount: integer('likes_count').default(0).notNull(),
    commentsCount: integer('comments_count').default(0).notNull(),
    repostsCount: integer('reposts_count').default(0).notNull(),
    sharesCount: integer('shares_count').default(0).notNull(),
    savesCount: integer('saves_count').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => ({
    authorIdx: index('posts_author_idx').on(t.authorId),
    kindIdx: index('posts_kind_idx').on(t.kind),
    createdIdx: index('posts_created_idx').on(t.createdAt),
  }),
);

export const postLikes = pgTable(
  'post_likes',
  {
    id: serial('id').primaryKey(),
    postId: integer('post_id')
      .references(() => posts.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    uniqueLike: uniqueIndex('post_likes_unique').on(t.postId, t.userId),
  }),
);

export const reposts = pgTable(
  'reposts',
  {
    id: serial('id').primaryKey(),
    postId: integer('post_id')
      .references(() => posts.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    uniqueRepost: uniqueIndex('reposts_unique').on(t.postId, t.userId),
  }),
);

export const collections = pgTable('collections', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const saves = pgTable(
  'saves',
  {
    id: serial('id').primaryKey(),
    postId: integer('post_id')
      .references(() => posts.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    collectionId: integer('collection_id').references(() => collections.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    uniqueSave: uniqueIndex('saves_unique').on(t.postId, t.userId),
  }),
);

export const comments = pgTable(
  'comments',
  {
    id: serial('id').primaryKey(),
    postId: integer('post_id')
      .references(() => posts.id, { onDelete: 'cascade' })
      .notNull(),
    authorId: integer('author_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    parentId: integer('parent_id'),
    body: text('body').notNull(),
    attachmentUrl: text('attachment_url').default('').notNull(),
    attachmentType: text('attachment_type').default('').notNull(), // '' | 'image' | 'gif'
    isPinned: boolean('is_pinned').default(false).notNull(),
    moderationStatus: text('moderation_status').default('approved').notNull(),
    likesCount: integer('likes_count').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => ({
    postIdx: index('comments_post_idx').on(t.postId),
  }),
);

export const commentLikes = pgTable(
  'comment_likes',
  {
    id: serial('id').primaryKey(),
    commentId: integer('comment_id')
      .references(() => comments.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    uniqueCommentLike: uniqueIndex('comment_likes_unique').on(t.commentId, t.userId),
  }),
);

export const videoViews = pgTable(
  'video_views',
  {
    id: serial('id').primaryKey(),
    postId: integer('post_id')
      .references(() => posts.id, { onDelete: 'cascade' })
      .notNull(),
    viewerId: integer('viewer_id').references(() => users.id, { onDelete: 'set null' }),
    watchSeconds: real('watch_seconds').default(0).notNull(),
    completed: boolean('completed').default(false).notNull(),
    skipped: boolean('skipped').default(false).notNull(),
    country: text('country').default('Номаълум').notNull(),
    viewerGender: text('viewer_gender').default('').notNull(),
    viewerAge: integer('viewer_age'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    postIdx: index('video_views_post_idx').on(t.postId),
    createdIdx: index('video_views_created_idx').on(t.createdAt),
  }),
);

export const profileViews = pgTable(
  'profile_views',
  {
    id: serial('id').primaryKey(),
    profileId: integer('profile_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    viewerId: integer('viewer_id').references(() => users.id, { onDelete: 'set null' }),
    country: text('country').default('Номаълум').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    profileIdx: index('profile_views_profile_idx').on(t.profileId),
    createdIdx: index('profile_views_created_idx').on(t.createdAt),
  }),
);

export const stories = pgTable(
  'stories',
  {
    id: serial('id').primaryKey(),
    authorId: integer('author_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    mediaUrl: text('media_url').notNull(),
    mediaType: text('media_type').default('image').notNull(), // 'image' | 'video'
    caption: text('caption').default('').notNull(),
    filterName: text('filter_name').default('normal').notNull(),
    location: text('location').default('').notNull(),
    audioTitle: text('audio_title').default('').notNull(),
    moderationStatus: text('moderation_status').default('approved').notNull(),
    linkedPostId: integer('linked_post_id'),
    isArchived: boolean('is_archived').default(false).notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    authorIdx: index('stories_author_idx').on(t.authorId),
    expiresIdx: index('stories_expires_idx').on(t.expiresAt),
  }),
);

export const storyViews = pgTable(
  'story_views',
  {
    id: serial('id').primaryKey(),
    storyId: integer('story_id')
      .references(() => stories.id, { onDelete: 'cascade' })
      .notNull(),
    viewerId: integer('viewer_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    uniqueStoryView: uniqueIndex('story_views_unique').on(t.storyId, t.viewerId),
  }),
);

export const storyReactions = pgTable('story_reactions', {
  id: serial('id').primaryKey(),
  storyId: integer('story_id')
    .references(() => stories.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  reaction: text('reaction').notNull(), // e.g., 'heart', 'fire', 'applause', 'spark'
  replyText: text('reply_text').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const conversations = pgTable('conversations', {
  id: serial('id').primaryKey(),
  userAId: integer('user_a_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  userBId: integer('user_b_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  isGroup: boolean('is_group').default(false).notNull(),
  title: text('title').default('').notNull(),
  isPinned: boolean('is_pinned').default(false).notNull(),
  requestStatus: text('request_status').default('accepted').notNull(), // 'accepted' | 'pending'
  createdById: integer('created_by_id').references(() => users.id, { onDelete: 'set null' }),
  lastMessageAt: timestamp('last_message_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const conversationMembers = pgTable(
  'conversation_members',
  {
    id: serial('id').primaryKey(),
    conversationId: integer('conversation_id')
      .references(() => conversations.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').default('member').notNull(), // 'admin' | 'member'
    joinedAt: timestamp('joined_at').defaultNow().notNull(),
  },
  (t) => ({
    uniqueMember: uniqueIndex('conv_member_unique').on(t.conversationId, t.userId),
    userIdx: index('conv_member_user_idx').on(t.userId),
  }),
);

export const chatNotes = pgTable('chat_notes', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  note: text('note').default('').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const messages = pgTable(
  'messages',
  {
    id: serial('id').primaryKey(),
    conversationId: integer('conversation_id')
      .references(() => conversations.id, { onDelete: 'cascade' })
      .notNull(),
    senderId: integer('sender_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    body: text('body').default('').notNull(),
    attachmentUrl: text('attachment_url').default('').notNull(),
    attachmentType: text('attachment_type').default('').notNull(), // 'image' | 'video' | 'audio' | 'file' | 'post' | 'gif'
    replyToId: integer('reply_to_id'),
    reactions: jsonb('reactions').$type<Record<string, number[]>>().default({}).notNull(),
    deliveredAt: timestamp('delivered_at').defaultNow().notNull(),
    seenAt: timestamp('seen_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    convIdx: index('messages_conv_idx').on(t.conversationId),
  }),
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    recipientId: integer('recipient_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    actorId: integer('actor_id').references(() => users.id, { onDelete: 'set null' }),
    type: text('type').notNull(), // 'like' | 'comment' | 'reply' | 'repost' | 'follow' | 'follow_request' | 'message' | 'mention'
    postId: integer('post_id').references(() => posts.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    isRead: boolean('is_read').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    recipientIdx: index('notifications_recipient_idx').on(t.recipientId),
  }),
);

export const hashtags = pgTable(
  'hashtags',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull().unique(),
    postsCount: integer('posts_count').default(0).notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => ({
    nameIdx: index('hashtags_name_idx').on(t.name),
  }),
);

export const searchHistory = pgTable('search_history', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  query: text('query').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const blockedUsers = pgTable(
  'blocked_users',
  {
    id: serial('id').primaryKey(),
    blockerId: integer('blocker_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    blockedId: integer('blocked_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    uniqueBlock: uniqueIndex('blocked_pair_unique').on(t.blockerId, t.blockedId),
  }),
);

export const restrictedUsers = pgTable(
  'restricted_users',
  {
    id: serial('id').primaryKey(),
    ownerId: integer('owner_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    targetId: integer('target_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    uniqueRestrict: uniqueIndex('restricted_pair_unique').on(t.ownerId, t.targetId),
  }),
);

export const notInterested = pgTable(
  'not_interested',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    postId: integer('post_id')
      .references(() => posts.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    uniqueNI: uniqueIndex('not_interested_unique').on(t.userId, t.postId),
  }),
);

export const reports = pgTable('reports', {
  id: serial('id').primaryKey(),
  reporterId: integer('reporter_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  targetType: text('target_type').notNull(), // 'post' | 'user' | 'comment'
  targetId: integer('target_id').notNull(),
  reason: text('reason').notNull(),
  details: text('details').default('').notNull(),
  status: text('status').default('open').notNull(), // 'open' | 'reviewed' | 'dismissed' | 'actioned'
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const aiConversations = pgTable(
  'ai_conversations',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    model: text('model').default('gemini-helium').notNull(),
    isPinned: boolean('is_pinned').default(false).notNull(),
    isArchived: boolean('is_archived').default(false).notNull(),
    lastInteractionId: text('last_interaction_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => ({
    userIdx: index('ai_conv_user_idx').on(t.userId),
  }),
);

export const aiMessages = pgTable(
  'ai_messages',
  {
    id: serial('id').primaryKey(),
    conversationId: integer('conversation_id')
      .references(() => aiConversations.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').notNull(), // 'user' | 'model'
    content: text('content').notNull(),
    model: text('model').default('').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    convIdx: index('ai_msg_conv_idx').on(t.conversationId),
  }),
);

export const aiSettings = pgTable('ai_settings', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  model: text('model').default('gemini-helium').notNull(),
  language: text('language').default('tg').notNull(),
  style: text('style').default('balanced').notNull(),
  systemInstructions: text('system_instructions').default('').notNull(),
  thinkingLevel: text('thinking_level').default('low').notNull(),
  memoryEnabled: boolean('memory_enabled').default(true).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorId: integer('actor_id').references(() => users.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').default('').notNull(),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const postMilestones = pgTable(
  'post_milestones',
  {
    id: serial('id').primaryKey(),
    postId: integer('post_id')
      .references(() => posts.id, { onDelete: 'cascade' })
      .notNull(),
    milestone: integer('milestone').notNull(),
    reachedAt: timestamp('reached_at').defaultNow().notNull(),
  },
  (t) => ({
    uniquePostMilestone: uniqueIndex('post_milestones_unique').on(t.postId, t.milestone),
  }),
);

export const liveStreams = pgTable(
  'live_streams',
  {
    id: serial('id').primaryKey(),
    hostId: integer('host_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    category: text('category').default('general').notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    viewersCount: integer('viewers_count').default(0).notNull(),
    likesCount: integer('likes_count').default(0).notNull(),
    giftsTotalCoins: integer('gifts_total_coins').default(0).notNull(),
    startedAt: timestamp('started_at').defaultNow().notNull(),
    endedAt: timestamp('ended_at'),
  },
  (t) => ({
    hostIdx: index('live_streams_host_idx').on(t.hostId),
    activeIdx: index('live_streams_active_idx').on(t.isActive),
  }),
);

export const liveComments = pgTable(
  'live_comments',
  {
    id: serial('id').primaryKey(),
    streamId: integer('stream_id')
      .references(() => liveStreams.id, { onDelete: 'cascade' })
      .notNull(),
    authorId: integer('author_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    body: text('body').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    streamIdx: index('live_comments_stream_idx').on(t.streamId),
  }),
);

export const giftTransactions = pgTable(
  'gift_transactions',
  {
    id: serial('id').primaryKey(),
    streamId: integer('stream_id').references(() => liveStreams.id, { onDelete: 'set null' }),
    senderId: integer('sender_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    recipientId: integer('recipient_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    giftCode: text('gift_code').notNull(),
    giftName: text('gift_name').notNull(),
    coins: integer('coins').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    streamIdx: index('gift_tx_stream_idx').on(t.streamId),
    senderIdx: index('gift_tx_sender_idx').on(t.senderId),
    recipientIdx: index('gift_tx_recipient_idx').on(t.recipientId),
  }),
);

export const appSessions = pgTable(
  'app_sessions',
  {
    id: serial('id').primaryKey(),
    tokenHash: text('token_hash').notNull().unique(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    tokenIdx: index('app_sessions_token_idx').on(t.tokenHash),
    userIdx: index('app_sessions_user_idx').on(t.userId),
  }),
);

export const storyLikes = pgTable(
  'story_likes',
  {
    id: serial('id').primaryKey(),
    storyId: integer('story_id')
      .references(() => stories.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    uniqueStoryLike: uniqueIndex('story_likes_unique').on(t.storyId, t.userId),
  }),
);

// Durable chunked media storage in PostgreSQL so uploaded videos, stories, photos,
// covers, voice notes, and avatars survive container restarts and Republish.
export const mediaChunks = pgTable(
  'media_chunks',
  {
    id: serial('id').primaryKey(),
    fileName: text('file_name').notNull(),
    chunkIndex: integer('chunk_index').notNull(),
    dataBase64: text('data_base64').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    uniqueFileChunk: uniqueIndex('media_chunks_file_idx_unique').on(t.fileName, t.chunkIndex),
    fileNameIdx: index('media_chunks_file_name_idx').on(t.fileName),
  }),
);

// Atomic single-winner slot table (PRIMARY KEY guarantees strictly 1 free checkmark platform-wide)
export const platformClaimSlots = pgTable('platform_claim_slots', {
  slotKey: text('slot_key').primaryKey(), // 'first_free_verified'
  claimedByUserId: integer('claimed_by_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  claimedAt: timestamp('claimed_at').defaultNow().notNull(),
});

// Premium verification subscriptions ($0 first founder, $5/month, $45/year)
export const subscriptions = pgTable(
  'subscriptions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    plan: text('plan').notNull(), // 'free_founder' | 'monthly' | 'yearly'
    priceCents: integer('price_cents').notNull(), // 0 | 500 | 4500
    currency: text('currency').default('USD').notNull(),
    status: text('status').default('pending_payment').notNull(), // 'active' | 'pending_payment' | 'cancelled' | 'expired'
    isFreeFounder: boolean('is_free_founder').default(false).notNull(),
    contactNote: text('contact_note').default('').notNull(),
    startedAt: timestamp('started_at'),
    expiresAt: timestamp('expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => ({
    statusIdx: index('subscriptions_status_idx').on(t.status),
  }),
);


