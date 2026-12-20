export interface UserProfile {
  id: number;
  uid?: string;
  email?: string;
  username: string;
  fullName: string;
  bio: string;
  avatarUrl: string;
  website: string;
  phone?: string;
  birthYear?: number | null;
  birthMonth?: number | null;
  birthDay?: number | null;
  gender?: string;
  country: string;
  hasPassword?: boolean;
  onboardingCompleted?: boolean;
  usernameChangedAt?: string | null;
  hasActiveStory?: boolean;
  isPrivate: boolean;
  isAdmin: boolean;
  isSuspended: boolean;
  isVerified: boolean;
  showProfileViews: boolean;
  showActivityStatus: boolean;
  messagePermission: string;
  commentPermission: string;
  storyPrivacy: string;
  archiveStories: boolean;
  language: 'tg' | 'ru' | 'en';
  theme: 'dark' | 'light' | 'system';
  neonEffects: boolean;
  animationsEnabled: boolean;
  fontSize: 'sm' | 'md' | 'lg';
  notifyLikes: boolean;
  notifyComments: boolean;
  notifyMessages: boolean;
  notifyFollowers: boolean;
  notifyMentions: boolean;
  notifyReposts: boolean;
  notifyMilestones?: boolean;
  twoFactorEnabled?: boolean;
  allowMentions?: string;
  pushNotifications?: boolean;
  videoQuality?: string;
  aiEnabled?: boolean;
  aiLanguage?: 'tg' | 'ru' | 'en';
  coinsBalance?: number;
  lastSeenAt: string;
  createdAt: string;
  postsCount?: number;
  followersCount?: number;
  followingCount?: number;
  likesReceived?: number;
  profileViewsCount?: number;
  followState?: 'none' | 'following' | 'requested' | 'self';
  isBlockedByMe?: boolean;
  isRestrictedByMe?: boolean;
}

export interface PostItem {
  id: number;
  authorId: number;
  kind: 'clip' | 'video' | 'image' | 'text';
  caption: string;
  mediaUrl: string;
  coverUrl: string;
  mediaUrls: string[];
  filterName: string;
  audioTitle: string;
  audioUrl?: string;
  audioCoverUrl?: string;
  location: string;
  category: string;
  audience: 'public' | 'followers' | 'private';
  quality: string;
  durationSec: number;
  commentsEnabled: boolean;
  hideLikes?: boolean;
  hideShares?: boolean;
  effectName?: string;
  speedRate?: number;
  trimStartSec?: number;
  trimEndSec?: number;
  origVolume?: number;
  musicVolume?: number;
  voiceVolume?: number;
  voiceUrl?: string;
  textOverlays?: TextOverlayItem[];
  stickers?: StickerItem[];
  moderationStatus?: 'pending' | 'approved' | 'rejected';
  moderationReason?: string;
  moderationReadyAt?: string | null;
  isTrialReel?: boolean;
  saveToDevice?: boolean;
  hashtags: string[];
  tags: string[];
  viewsCount: number;
  likesCount: number;
  commentsCount: number;
  repostsCount: number;
  sharesCount: number;
  savesCount: number;
  createdAt: string;
  author: {
    id: number;
    username: string;
    fullName: string;
    avatarUrl: string;
    isVerified: boolean;
    hasActiveStory?: boolean;
  };
  likedByMe?: boolean;
  repostedByMe?: boolean;
  savedByMe?: boolean;
  followingAuthor?: boolean;
  repostedBy?: { id: number; username: string; fullName: string } | null;
}

export interface CommentItem {
  id: number;
  postId: number;
  authorId: number;
  parentId: number | null;
  body: string;
  attachmentUrl?: string;
  attachmentType?: '' | 'image' | 'gif';
  isPinned?: boolean;
  likesCount: number;
  createdAt: string;
  updatedAt?: string;
  likedByMe?: boolean;
  author: {
    id: number;
    username: string;
    fullName: string;
    avatarUrl: string;
    isVerified: boolean;
  };
}

export interface StoryItem {
  id: number;
  authorId: number;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  caption: string;
  filterName: string;
  location?: string;
  audioTitle?: string;
  moderationStatus?: 'pending' | 'approved' | 'rejected';
  isArchived: boolean;
  expiresAt: string;
  createdAt: string;
  viewedByMe?: boolean;
  likedByMe?: boolean;
  likesCount?: number;
  viewsCount?: number;
  author: {
    id: number;
    username: string;
    fullName: string;
    avatarUrl: string;
    isVerified: boolean;
  };
}

export interface StoryGroup {
  author: {
    id: number;
    username: string;
    fullName: string;
    avatarUrl: string;
    isVerified: boolean;
  };
  hasUnseen: boolean;
  stories: StoryItem[];
}

export interface NotificationItem {
  id: number;
  type: string;
  postId: number | null;
  text: string;
  isRead: boolean;
  createdAt: string;
  actor: {
    id: number;
    username: string;
    fullName: string;
    avatarUrl: string;
  } | null;
}

export interface ConversationItem {
  id: number;
  isGroup: boolean;
  title: string;
  isPinned?: boolean;
  requestStatus?: 'accepted' | 'pending';
  createdById?: number | null;
  lastMessageAt: string;
  peer: {
    id: number;
    username: string;
    fullName: string;
    avatarUrl: string;
    lastSeenAt: string;
    showActivityStatus: boolean;
  };
  members?: Array<{
    id: number;
    username: string;
    fullName: string;
    avatarUrl: string;
    role: string;
  }>;
  lastMessage: {
    id: number;
    body: string;
    attachmentType: string;
    senderId: number;
    senderName?: string;
    createdAt: string;
    seenAt: string | null;
  } | null;
  unreadCount: number;
}

export interface ChatNoteItem {
  userId: number;
  username: string;
  fullName: string;
  avatarUrl: string;
  note: string;
  updatedAt: string;
  isOnline?: boolean;
}

export interface ChatMessageItem {
  id: number;
  conversationId: number;
  senderId: number;
  senderName?: string;
  senderAvatarUrl?: string;
  body: string;
  attachmentUrl: string;
  attachmentType: string;
  replyToId: number | null;
  reactions?: Record<string, number[]>;
  deliveredAt: string;
  seenAt: string | null;
  createdAt: string;
}

export interface AiConversationItem {
  id: number;
  title: string;
  model: string;
  isPinned: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AiMessageItem {
  id: number;
  conversationId: number;
  role: 'user' | 'model';
  content: string;
  model: string;
  createdAt: string;
}

export interface AiSettingsData {
  model: string;
  language: 'tg' | 'ru' | 'en';
  style: 'concise' | 'balanced' | 'creative' | 'technical';
  systemInstructions: string;
  thinkingLevel: 'minimal' | 'low' | 'medium' | 'high';
  memoryEnabled: boolean;
}

export interface CollectionItem {
  id: number;
  name: string;
  itemsCount: number;
  createdAt: string;
}

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  coverUrl: string;
  previewUrl: string;
  durationSec: number;
  source: 'youtube' | 'itunes';
  externalUrl?: string;
}

export interface LiveStreamItem {
  id: number;
  hostId: number;
  title: string;
  category: string;
  isActive: boolean;
  viewersCount: number;
  likesCount: number;
  giftsTotalCoins: number;
  startedAt: string;
  endedAt: string | null;
  host: {
    id: number;
    username: string;
    fullName: string;
    avatarUrl: string;
    isVerified: boolean;
  };
}

export interface LiveCommentItem {
  id: number;
  streamId: number;
  authorId: number;
  body: string;
  createdAt: string;
  author: {
    id: number;
    username: string;
    fullName: string;
    avatarUrl: string;
    isVerified: boolean;
  };
}

export interface GiftItem {
  code: string;
  name: string;
  emoji: string;
  coins: number;
  tier: 'classic' | 'premium' | 'royal';
}

export interface GiftTransactionItem {
  id: number;
  streamId: number | null;
  giftCode: string;
  giftName: string;
  coins: number;
  createdAt: string;
  sender?: { id: number; username: string; fullName: string; avatarUrl: string };
  recipient?: { id: number; username: string; fullName: string; avatarUrl: string };
}

export interface StoryAnalyticsViewer {
  id: number;
  username: string;
  fullName: string;
  avatarUrl: string;
  isVerified?: boolean;
  viewedAt: string;
}

export interface StoryAnalyticsReaction {
  id: number;
  reaction: string;
  replyText: string;
  createdAt: string;
  user: {
    id: number;
    username: string;
    fullName: string;
    avatarUrl: string;
  };
}

export interface StoryAnalytics {
  totalViews: number;
  uniqueViewers: number;
  viewers: StoryAnalyticsViewer[];
  reactions: StoryAnalyticsReaction[];
  reactionCounts: Record<string, number>;
}

export interface TextOverlayItem {
  id: string;
  text: string;
  font: string;
  color: string;
  bg: string;
  size: number;
  x: number;
  y: number;
}

export interface StickerItem {
  id: string;
  content: string;
  x: number;
  y: number;
  size: number;
  rotate: number;
}

export interface GifItem {
  id: string;
  title: string;
  url: string;
  previewUrl: string;
  source: 'giphy' | 'tenor' | 'catalog';
}

export interface ShareRecipient {
  id: number;
  username: string;
  fullName: string;
  avatarUrl: string;
  isVerified: boolean;
  relation: 'chat' | 'following' | 'recent';
  conversationId?: number;
}

export interface PostAnalyticsData {
  post: {
    id: number;
    kind: string;
    caption: string;
    mediaUrl: string;
    createdAt: string;
    viewsCount: number;
    likesCount: number;
    commentsCount: number;
    sharesCount: number;
    savesCount: number;
    repostsCount: number;
    moderationStatus: string;
  };
  uniqueViewersCount: number;
  avgWatchSeconds: number;
  completionRate: number;
  countries: Array<{ label: string; count: number; percent: number }>;
  genders: Array<{ label: string; count: number; percent: number }>;
  ages: Array<{ label: string; count: number; percent: number }>;
  recentViewers: Array<{
    id: number;
    username: string;
    fullName: string;
    avatarUrl: string;
    watchSeconds: number;
    completed: boolean;
    viewedAt: string;
  }>;
}

export type AppTab = 'home' | 'clips' | 'ai' | 'search' | 'profile';
