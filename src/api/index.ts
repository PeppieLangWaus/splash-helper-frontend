import type {
  ActiveSession,
  ArchivedSession,
  AdminUser,
  SplashEntry,
  Community,
  CommunitySummary,
  CommunitySplasher,
  SplasherWebhooks,
  SplasherVotes,
  Rank,
  DiscordServerConfig,
  PayoutTicket,
} from '../types';
import type { ChatChannelListing, CommunityChatConfig } from '../types/chatbox';
import { serializeInventory } from '../types/gear';
import type { EquipmentDataResponse, GearInventory, GearLoadout, GearLoadoutSlots, GuideLoadoutAssignment, ItemListResponse } from '../types/gear';
import type { LinkPreviewResult } from '../types/linkPreview';

export interface WebhookUpdate {
  activeWebhookUrl?: string;
  historyWebhookUrl?: string;
}

const BASE = `${import.meta.env.VITE_API_BASE_URL}`;

function authHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

export async function uploadJson(entries: SplashEntry[]): Promise<{ message: string; added: number; skipped: number }> {
  const res = await fetch(`${BASE}/sessions/upload`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(entries),
  });
  const data = (await res.json()) as { message?: string; added?: number; skipped?: number; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Upload failed');
  return data as { message: string; added: number; skipped: number };
}

export async function setupAccount(
  setupToken: string,
  password: string,
): Promise<{ token: string; username: string; message: string; isAdmin: boolean; communityEligible: boolean }> {
  const res = await fetch(`${BASE}/auth/setup/${encodeURIComponent(setupToken)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const data = (await res.json()) as {
    token?: string;
    username?: string;
    message?: string;
    isAdmin?: boolean;
    communityEligible?: boolean;
    error?: string;
  };
  if (!res.ok) throw new Error(data.error ?? 'Setup failed');
  return {
    token: data.token!,
    username: data.username!,
    message: data.message!,
    isAdmin: data.isAdmin ?? false,
    communityEligible: data.communityEligible ?? false,
  };
}

export async function requestPasswordReset(email: string): Promise<{ message: string }> {
  const res = await fetch(`${BASE}/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  const data = (await res.json()) as { message?: string; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Request failed');
  return { message: data.message ?? '' };
}

export async function confirmPasswordReset(
  resetToken: string,
  newPassword: string,
): Promise<{ token: string; username: string; message: string; isAdmin: boolean; communityEligible: boolean }> {
  const res = await fetch(`${BASE}/auth/reset-password/${encodeURIComponent(resetToken)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ newPassword }),
  });
  const data = (await res.json()) as {
    token?: string;
    username?: string;
    message?: string;
    isAdmin?: boolean;
    communityEligible?: boolean;
    error?: string;
  };
  if (!res.ok) throw new Error(data.error ?? 'Password reset failed');
  return {
    token: data.token!,
    username: data.username!,
    message: data.message!,
    isAdmin: data.isAdmin ?? false,
    communityEligible: data.communityEligible ?? false,
  };
}

export async function verifyEmailToken(verifyToken: string): Promise<{ message: string }> {
  const res = await fetch(`${BASE}/auth/verify-email/${encodeURIComponent(verifyToken)}`);
  const data = (await res.json()) as { message?: string; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Verification failed');
  return { message: data.message ?? '' };
}

export async function updateAccountEmail(
  email: string,
  currentPassword: string,
  token: string,
): Promise<{ email: string; emailVerifiedAt: string | null; message: string }> {
  const res = await fetch(`${BASE}/auth/email`, {
    method: 'POST',
    headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, currentPassword }),
  });
  const data = (await res.json()) as { email?: string; emailVerifiedAt?: string | null; message?: string; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to update email');
  return { email: data.email!, emailVerifiedAt: data.emailVerifiedAt ?? null, message: data.message ?? '' };
}

export async function resendVerificationEmail(token: string): Promise<{ message: string }> {
  const res = await fetch(`${BASE}/auth/resend-verification`, {
    method: 'POST',
    headers: authHeaders(token),
  });
  const data = (await res.json()) as { message?: string; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to resend verification email');
  return { message: data.message ?? '' };
}

export async function getPublicChatChannels(): Promise<ChatChannelListing[]> {
  const res = await fetch(`${BASE}/chat-channels`);
  if (!res.ok) throw new Error('Failed to fetch chat channels');
  const data = (await res.json()) as { channels?: ChatChannelListing[] };
  return data.channels ?? [];
}

export async function getLinkPreview(url: string): Promise<LinkPreviewResult> {
  const res = await fetch(`${BASE}/link-preview?url=${encodeURIComponent(url)}`);
  if (!res.ok) throw new Error('Failed to fetch link preview');
  return (await res.json()) as LinkPreviewResult;
}

export async function getActiveSessions(): Promise<ActiveSession[]> {
  const res = await fetch(`${BASE}/splashers`);
  if (!res.ok) throw new Error('Failed to fetch active sessions');
  const data = (await res.json()) as { sessions: ActiveSession[] };
  return data.sessions;
}

export async function getSplasherVotes(username: string): Promise<SplasherVotes> {
  const res = await fetch(`${BASE}/splashers/${encodeURIComponent(username)}/votes`);
  const data = (await res.json()) as Partial<SplasherVotes> & { error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to fetch votes');
  return { likes: data.likes ?? 0, dislikes: data.dislikes ?? 0, myVote: data.myVote ?? null };
}

export async function voteSplasher(username: string, value: 1 | -1): Promise<SplasherVotes> {
  const res = await fetch(`${BASE}/splashers/${encodeURIComponent(username)}/vote`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ value }),
  });
  const data = (await res.json()) as Partial<SplasherVotes> & { error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to vote');
  return { likes: data.likes ?? 0, dislikes: data.dislikes ?? 0, myVote: data.myVote ?? null };
}

export async function getArchivedSessions(
  username: string,
  token: string,
): Promise<{ username: string; sessions: ArchivedSession[]; token?: string; email?: string; emailVerifiedAt?: string } & SplasherWebhooks> {
  const res = await fetch(`${BASE}/splashers/${encodeURIComponent(username)}`, {
    headers: authHeaders(token),
  });
  const data = (await res.json()) as {
    username?: string;
    sessions?: ArchivedSession[];
    discordActiveWebhookUrl?: string;
    discordHistoryWebhookUrl?: string;
    token?: string;
    email?: string;
    emailVerifiedAt?: string;
    error?: string;
  };
  if (!res.ok) throw new Error(data.error ?? `Failed to fetch sessions for "${username}"`);
  return data as { username: string; sessions: ArchivedSession[]; token?: string; email?: string; emailVerifiedAt?: string } & SplasherWebhooks;
}

export async function setSplasherWebhook(
  username: string,
  update: WebhookUpdate,
  token: string,
): Promise<SplasherWebhooks> {
  const res = await fetch(`${BASE}/splashers/${encodeURIComponent(username)}/webhook`, {
    method: 'PUT',
    headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify(update),
  });
  const data = (await res.json()) as SplasherWebhooks & { error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to update webhook');
  return data;
}

export async function adminGetUsers(token: string): Promise<AdminUser[]> {
  const res = await fetch(`${BASE}/admin/users`, { headers: authHeaders(token) });
  const data = (await res.json()) as { users?: AdminUser[]; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to fetch users');
  return data.users!;
}

export async function adminPromoteUser(
  username: string,
  adminSecret: string,
  token: string,
): Promise<{ message: string; isAdmin: boolean }> {
  const res = await fetch(`${BASE}/admin/promote/${encodeURIComponent(username)}`, {
    method: 'POST',
    headers: { ...authHeaders(token), 'x-admin-secret': adminSecret },
  });
  const data = (await res.json()) as { message?: string; isAdmin?: boolean; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Promote failed');
  return data as { message: string; isAdmin: boolean };
}

export async function adminDeleteUser(username: string, token: string): Promise<void> {
  const res = await fetch(`${BASE}/admin/users/${encodeURIComponent(username)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  if (!res.ok) {
    const data = (await res.json()) as { error?: string };
    throw new Error(data.error ?? 'Delete failed');
  }
}

export async function adminGetSessions(token: string): Promise<ArchivedSession[]> {
  const res = await fetch(`${BASE}/admin/sessions`, { headers: authHeaders(token) });
  const data = (await res.json()) as { sessions?: ArchivedSession[]; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to fetch sessions');
  return data.sessions!;
}

export async function adminDeleteSession(sessionId: string, token: string): Promise<void> {
  const res = await fetch(`${BASE}/admin/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  if (!res.ok) {
    const data = (await res.json()) as { error?: string };
    throw new Error(data.error ?? 'Delete failed');
  }
}

export async function adminSetCommunityEligibility(
  username: string,
  token: string,
): Promise<{ message: string; communityEligible: boolean }> {
  const res = await fetch(`${BASE}/admin/community-eligibility/${encodeURIComponent(username)}`, {
    method: 'POST',
    headers: authHeaders(token),
  });
  const data = (await res.json()) as { message?: string; communityEligible?: boolean; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to update community eligibility');
  return data as { message: string; communityEligible: boolean };
}

export async function adminSendResetLink(username: string, token: string): Promise<{ message: string }> {
  const res = await fetch(`${BASE}/admin/users/${encodeURIComponent(username)}/send-reset-link`, {
    method: 'POST',
    headers: authHeaders(token),
  });
  const data = (await res.json()) as { message?: string; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to send reset link');
  return { message: data.message ?? '' };
}

export async function getMyCommunities(token: string): Promise<Community[]> {
  const res = await fetch(`${BASE}/communities/mine`, { headers: authHeaders(token) });
  const data = (await res.json()) as { communities?: Community[]; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to fetch communities');
  return data.communities ?? [];
}

export async function createCommunity(name: string, token: string): Promise<Community> {
  const res = await fetch(`${BASE}/communities`, {
    method: 'POST',
    headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  const data = (await res.json()) as { community?: Community; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to create community');
  return data.community!;
}

export async function setCommunityWebhook(
  communityId: string,
  update: WebhookUpdate,
  token: string,
): Promise<Community> {
  const res = await fetch(`${BASE}/communities/${encodeURIComponent(communityId)}/webhook`, {
    method: 'PUT',
    headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify(update),
  });
  const data = (await res.json()) as { community?: Community; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to update webhook');
  return data.community!;
}

export async function getCommunitySplashers(communityId: string, token: string): Promise<CommunitySplasher[]> {
  const res = await fetch(`${BASE}/communities/${encodeURIComponent(communityId)}/splashers`, {
    headers: authHeaders(token),
  });
  const data = (await res.json()) as { splashers?: CommunitySplasher[]; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to fetch splashers');
  return data.splashers ?? [];
}

export async function getMyPayouts(
  communityId: string,
  token: string,
): Promise<{ communityName: string; payouts: PayoutTicket[] }> {
  const res = await fetch(`${BASE}/communities/${encodeURIComponent(communityId)}/my-payouts`, {
    headers: authHeaders(token),
  });
  const data = (await res.json()) as { communityName?: string; payouts?: PayoutTicket[]; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to fetch payout history');
  return { communityName: data.communityName ?? '', payouts: data.payouts ?? [] };
}

export async function getAllCommunities(token: string): Promise<CommunitySummary[]> {
  const res = await fetch(`${BASE}/communities`, { headers: authHeaders(token) });
  const data = (await res.json()) as { communities?: CommunitySummary[]; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to fetch communities');
  return data.communities ?? [];
}

export async function applyToCommunity(communityId: string, token: string): Promise<{ status: 'added' | 'pending' }> {
  const res = await fetch(`${BASE}/communities/${encodeURIComponent(communityId)}/apply`, {
    method: 'POST',
    headers: authHeaders(token),
  });
  const data = (await res.json()) as { status?: 'added' | 'pending'; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to apply');
  return { status: data.status! };
}

export async function regenerateCommunityApiToken(communityId: string, token: string): Promise<string> {
  const res = await fetch(`${BASE}/communities/${encodeURIComponent(communityId)}/api-token/regenerate`, {
    method: 'POST',
    headers: authHeaders(token),
  });
  const data = (await res.json()) as { apiToken?: string; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to regenerate API token');
  return data.apiToken!;
}

export async function setCommunityDiscordInvite(
  communityId: string,
  discordInviteUrl: string,
  token: string,
): Promise<Community> {
  const res = await fetch(`${BASE}/communities/${encodeURIComponent(communityId)}/discord-invite`, {
    method: 'PUT',
    headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ discordInviteUrl }),
  });
  const data = (await res.json()) as { community?: Community; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to update Discord invite link');
  return data.community!;
}

export async function getCommunityChatConfig(communityId: string, token: string): Promise<CommunityChatConfig> {
  const res = await fetch(`${BASE}/communities/${encodeURIComponent(communityId)}/chat-config`, {
    headers: authHeaders(token),
  });
  const data = (await res.json()) as CommunityChatConfig & { error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to fetch chat settings');
  return data;
}

export interface ChatConfigUpdate {
  friendsChatOwner?: string;
  friendsChatDisplayName?: string;
  clanChatName?: string;
  discordFriendsChatWebhookUrl?: string;
  discordClanChatWebhookUrl?: string;
}

export async function setCommunityChatConfig(
  communityId: string,
  update: ChatConfigUpdate,
  token: string,
): Promise<CommunityChatConfig> {
  const res = await fetch(`${BASE}/communities/${encodeURIComponent(communityId)}/chat-config`, {
    method: 'PUT',
    headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify(update),
  });
  const data = (await res.json()) as CommunityChatConfig & { error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to update chat settings');
  return data;
}

export interface DiscordConfigUpdate {
  supportRoleIds?: string[];
  supportTicketChannelId?: string;
  splasherLinkChannelId?: string;
  historyChannelId?: string;
  activeWorldsChannelId?: string;
  autoAddSplashers?: boolean;
  bankChannelId?: string;
  bankManagerRoleIds?: string[];
  minPayoutGp?: number;
}

export async function getCommunityDiscordConfig(
  communityId: string,
  token: string,
): Promise<DiscordServerConfig | null> {
  const res = await fetch(`${BASE}/communities/${encodeURIComponent(communityId)}/discord-config`, {
    headers: authHeaders(token),
  });
  const data = (await res.json()) as { config?: DiscordServerConfig | null; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to fetch Discord config');
  return data.config ?? null;
}

export async function setCommunityDiscordConfig(
  communityId: string,
  update: DiscordConfigUpdate,
  token: string,
): Promise<DiscordServerConfig> {
  const res = await fetch(`${BASE}/communities/${encodeURIComponent(communityId)}/discord-config`, {
    method: 'PUT',
    headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify(update),
  });
  const data = (await res.json()) as { config?: DiscordServerConfig; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to update Discord config');
  return data.config!;
}

export async function getCommunityRanks(communityId: string, token: string): Promise<Rank[]> {
  const res = await fetch(`${BASE}/communities/${encodeURIComponent(communityId)}/ranks`, {
    headers: authHeaders(token),
  });
  const data = (await res.json()) as { ranks?: Rank[]; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to fetch ranks');
  return data.ranks ?? [];
}

export async function createCommunityRank(
  communityId: string,
  name: string,
  hourlyRate: number,
  token: string,
): Promise<Rank> {
  const res = await fetch(`${BASE}/communities/${encodeURIComponent(communityId)}/ranks`, {
    method: 'POST',
    headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, hourlyRate }),
  });
  const data = (await res.json()) as { rank?: Rank; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to create rank');
  return data.rank!;
}

export async function updateCommunityRank(
  communityId: string,
  rankId: string,
  updates: { name?: string; hourlyRate?: number },
  token: string,
): Promise<Rank> {
  const res = await fetch(`${BASE}/communities/${encodeURIComponent(communityId)}/ranks/${encodeURIComponent(rankId)}`, {
    method: 'PUT',
    headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
  const data = (await res.json()) as { rank?: Rank; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to update rank');
  return data.rank!;
}

export async function deleteCommunityRank(communityId: string, rankId: string, token: string): Promise<void> {
  const res = await fetch(`${BASE}/communities/${encodeURIComponent(communityId)}/ranks/${encodeURIComponent(rankId)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  if (!res.ok) {
    const data = (await res.json()) as { error?: string };
    throw new Error(data.error ?? 'Failed to delete rank');
  }
}

export async function setCommunityMemberRank(
  communityId: string,
  username: string,
  rankId: string,
  token: string,
): Promise<{ username: string; rank: { id: string; name: string; hourlyRate: number } }> {
  const res = await fetch(
    `${BASE}/communities/${encodeURIComponent(communityId)}/members/${encodeURIComponent(username)}/rank`,
    {
      method: 'PUT',
      headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
      body: JSON.stringify({ rankId }),
    },
  );
  const data = (await res.json()) as { username?: string; rank?: { id: string; name: string; hourlyRate: number }; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to assign rank');
  return { username: data.username!, rank: data.rank! };
}

export async function setCommunityMemberWebhook(
  communityId: string,
  username: string,
  update: WebhookUpdate,
  token: string,
): Promise<SplasherWebhooks> {
  const res = await fetch(
    `${BASE}/communities/${encodeURIComponent(communityId)}/members/${encodeURIComponent(username)}/webhook`,
    {
      method: 'PUT',
      headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
      body: JSON.stringify(update),
    },
  );
  const data = (await res.json()) as SplasherWebhooks & { error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to update webhook');
  return data;
}

export async function adminGetCommunities(token: string): Promise<Community[]> {
  const res = await fetch(`${BASE}/admin/communities`, { headers: authHeaders(token) });
  const data = (await res.json()) as { communities?: Community[]; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to fetch communities');
  return data.communities ?? [];
}

export async function adminAssignUsersToCommunity(
  communityId: string,
  usernames: string[],
  token: string,
): Promise<{ message: string; community: Community; notFound: string[] }> {
  const res = await fetch(`${BASE}/admin/communities/${encodeURIComponent(communityId)}/members`, {
    method: 'POST',
    headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ usernames }),
  });
  const data = (await res.json()) as { message?: string; community?: Community; notFound?: string[]; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to assign splashers to community');
  return { message: data.message!, community: data.community!, notFound: data.notFound ?? [] };
}

export async function adminRemoveUserFromCommunity(
  communityId: string,
  username: string,
  token: string,
): Promise<void> {
  const res = await fetch(
    `${BASE}/admin/communities/${encodeURIComponent(communityId)}/members/${encodeURIComponent(username)}`,
    { method: 'DELETE', headers: authHeaders(token) },
  );
  if (!res.ok) {
    const data = (await res.json()) as { error?: string };
    throw new Error(data.error ?? 'Failed to remove splasher from community');
  }
}

export async function adminDeleteCommunity(communityId: string, token: string): Promise<void> {
  const res = await fetch(`${BASE}/admin/communities/${encodeURIComponent(communityId)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  if (!res.ok) {
    const data = (await res.json()) as { error?: string };
    throw new Error(data.error ?? 'Failed to delete community');
  }
}

export async function fetchEquipmentData(): Promise<EquipmentDataResponse> {
  const res = await fetch(`${BASE}/equipment`);
  const data = (await res.json()) as Partial<EquipmentDataResponse> & { error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to load equipment data');
  return { items: data.items ?? [], sourceVersion: data.sourceVersion ?? '' };
}

export async function fetchItemList(): Promise<ItemListResponse> {
  const res = await fetch(`${BASE}/items`);
  const data = (await res.json()) as Partial<ItemListResponse> & { error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to load item list');
  return { items: data.items ?? [], sourceVersion: data.sourceVersion ?? '' };
}

export async function saveGearLoadout(
  slots: GearLoadoutSlots,
  inventory: GearInventory,
  name: string | undefined,
  token: string,
): Promise<GearLoadout> {
  const res = await fetch(`${BASE}/gear-loadouts`, {
    method: 'POST',
    headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, slots, ...serializeInventory(inventory) }),
  });
  const data = (await res.json()) as { loadout?: GearLoadout; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to save loadout');
  return data.loadout!;
}

export async function updateGearLoadout(
  slug: string,
  slots: GearLoadoutSlots,
  inventory: GearInventory,
  name: string | undefined,
  token: string,
): Promise<GearLoadout> {
  const res = await fetch(`${BASE}/gear-loadouts/${encodeURIComponent(slug)}`, {
    method: 'PUT',
    headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, slots, ...serializeInventory(inventory) }),
  });
  const data = (await res.json()) as { loadout?: GearLoadout; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to update loadout');
  return data.loadout!;
}

export async function myGearLoadouts(token: string): Promise<GearLoadout[]> {
  const res = await fetch(`${BASE}/gear-loadouts/mine`, { headers: authHeaders(token) });
  const data = (await res.json()) as { loadouts?: GearLoadout[]; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to load your loadouts');
  return data.loadouts ?? [];
}

export async function deleteGearLoadout(slug: string, token: string): Promise<void> {
  const res = await fetch(`${BASE}/gear-loadouts/${encodeURIComponent(slug)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  if (!res.ok) {
    const data = (await res.json()) as { error?: string };
    throw new Error(data.error ?? 'Failed to delete loadout');
  }
}

export async function shareGearLoadout(slots: GearLoadoutSlots, inventory: GearInventory, name?: string): Promise<string> {
  const res = await fetch(`${BASE}/gear-loadouts/share`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, slots, ...serializeInventory(inventory) }),
  });
  const data = (await res.json()) as { slug?: string; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to share loadout');
  return data.slug!;
}

export async function fetchGearLoadout(slug: string): Promise<GearLoadout> {
  const res = await fetch(`${BASE}/gear-loadouts/${encodeURIComponent(slug)}`);
  const data = (await res.json()) as { loadout?: GearLoadout; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Loadout not found');
  return data.loadout!;
}

export async function fetchGuideLoadout(guideKey: string): Promise<GearLoadout> {
  const res = await fetch(`${BASE}/guide-loadouts/${encodeURIComponent(guideKey)}`);
  const data = (await res.json()) as { loadout?: GearLoadout; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Setup not found');
  return data.loadout!;
}

export async function adminListGuideLoadouts(token: string): Promise<GuideLoadoutAssignment[]> {
  const res = await fetch(`${BASE}/guide-loadouts`, { headers: authHeaders(token) });
  const data = (await res.json()) as { guideLoadouts?: GuideLoadoutAssignment[]; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to load guide setups');
  return data.guideLoadouts ?? [];
}

export async function adminAssignGuideLoadout(guideKey: string, slug: string, token: string): Promise<void> {
  const res = await fetch(`${BASE}/guide-loadouts/${encodeURIComponent(guideKey)}`, {
    method: 'PUT',
    headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ slug }),
  });
  if (!res.ok) {
    const data = (await res.json()) as { error?: string };
    throw new Error(data.error ?? 'Failed to assign setup to guide');
  }
}

export async function adminUnassignGuideLoadout(guideKey: string, token: string): Promise<void> {
  const res = await fetch(`${BASE}/guide-loadouts/${encodeURIComponent(guideKey)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  if (!res.ok) {
    const data = (await res.json()) as { error?: string };
    throw new Error(data.error ?? 'Failed to unassign setup from guide');
  }
}

export async function fetchItemPrices(ids: number[]): Promise<Record<number, number | null>> {
  if (ids.length === 0) return {};
  const res = await fetch(`${BASE}/items/prices?ids=${ids.join(',')}`);
  const data = (await res.json()) as { prices?: Record<string, number | null>; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to load item prices');
  return Object.fromEntries(Object.entries(data.prices ?? {}).map(([id, price]) => [Number(id), price]));
}

export async function devGetAdminToken(): Promise<{ token: string; username: string; isAdmin: boolean; communityEligible: boolean }> {
  const res = await fetch(`${BASE}/dev/admin-token`, { method: 'POST' });
  const data = (await res.json()) as {
    token?: string;
    username?: string;
    isAdmin?: boolean;
    communityEligible?: boolean;
    error?: string;
  };
  if (!res.ok) throw new Error(data.error ?? 'Failed to get dev admin token');
  return {
    token: data.token!,
    username: data.username!,
    isAdmin: data.isAdmin ?? false,
    communityEligible: data.communityEligible ?? false,
  };
}

export async function devAddFakeSession(username: string, pinned = false): Promise<ActiveSession> {
  const res = await fetch(`${BASE}/dev/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, pinned }),
  });
  const data = (await res.json()) as ActiveSession & { error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to add fake session');
  return data;
}

export async function devSetFakeSessionPinned(username: string, pinned: boolean): Promise<{ username: string; pinned: boolean }> {
  const res = await fetch(`${BASE}/dev/sessions/${encodeURIComponent(username)}/pin`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pinned }),
  });
  const data = (await res.json()) as { username?: string; pinned?: boolean; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to update fake session');
  return { username: data.username ?? username, pinned: data.pinned ?? pinned };
}

export async function devTickFakeSession(username: string): Promise<ActiveSession> {
  const res = await fetch(`${BASE}/dev/sessions/${encodeURIComponent(username)}/tick`, {
    method: 'POST',
  });
  const data = (await res.json()) as ActiveSession & { error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to update fake session');
  return data;
}

export async function devRemoveFakeSession(username: string): Promise<void> {
  const res = await fetch(`${BASE}/dev/sessions/${encodeURIComponent(username)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const data = (await res.json()) as { error?: string };
    throw new Error(data.error ?? 'Failed to remove fake session');
  }
}

export async function devReset(): Promise<{ message: string; collectionsCleared: string[] }> {
  const res = await fetch(`${BASE}/dev/reset`, { method: 'POST' });
  const data = (await res.json()) as { message?: string; collectionsCleared?: string[]; error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Failed to reset dev data');
  return { message: data.message ?? 'Dev data reset', collectionsCleared: data.collectionsCleared ?? [] };
}

export interface SimulatorSceneSummary {
  id: string;
  name: string;
  isPublic: boolean;
  guideName: string | null;
  username: string;
  url: string;
  updatedAt: string;
}

export interface SimulatorSceneDetail extends SimulatorSceneSummary {
  scene: string;
  isOwner: boolean;
}

export interface SimulatorSceneFields {
  scene?: string;
  name?: string;
  isPublic?: boolean;
  guideName?: string | null;
}

async function simulatorSceneRequest<T>(path: string, token: string | null, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${BASE}/simulator-scenes${path}`, {
    method: init.method,
    headers: {
      ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? authHeaders(token) : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Scene request failed');
  return data;
}

export function createSimulatorScene(fields: SimulatorSceneFields, token: string): Promise<SimulatorSceneSummary> {
  return simulatorSceneRequest('', token, { method: 'POST', body: fields });
}

export function updateSimulatorScene(id: string, fields: SimulatorSceneFields, token: string): Promise<SimulatorSceneSummary> {
  return simulatorSceneRequest(`/${encodeURIComponent(id)}`, token, { method: 'PUT', body: fields });
}

export async function mySimulatorScenes(token: string): Promise<SimulatorSceneSummary[]> {
  return (await simulatorSceneRequest<{ scenes: SimulatorSceneSummary[] }>('/mine', token)).scenes;
}

export async function deleteSimulatorScene(id: string, token: string): Promise<void> {
  await simulatorSceneRequest(`/${encodeURIComponent(id)}`, token, { method: 'DELETE' });
}

/** `token` is optional: a private scene only opens for its owner. */
export function getSimulatorScene(id: string, token: string | null): Promise<SimulatorSceneDetail> {
  return simulatorSceneRequest(`/${encodeURIComponent(id)}`, token);
}

export function getGuideSimulatorScene(guideName: string): Promise<SimulatorSceneDetail> {
  return simulatorSceneRequest(`/guide/${encodeURIComponent(guideName)}`, null);
}
