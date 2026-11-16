import { useState, useEffect, useCallback } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import AllSplashersView from './views/AllSplashersView/AllSplashersView';
import UserView from './views/UserView/UserView';
import LoginView from './views/LoginView';
import ForgotPasswordView from './views/ForgotPasswordView';
import ResetPasswordView from './views/ResetPasswordView';
import VerifyEmailView from './views/VerifyEmailView';
import SetupAccountView from './views/SetupAccountView';
import AdminView from './views/AdminView/AdminView';
import CommunityView from './views/CommunityView';
import AccountSettingsView from './views/AccountSettingsView/AccountSettingsView';
import DevSessionsPanel from './views/DevSessionsPanel';
import DiscordBotView from './views/DiscordBotView';
import TermsOfServiceView from './views/TermsOfServiceView';
import PrivacyPolicyView from './views/PrivacyPolicyView';
import GearPickerView from './views/GearPickerView';
import NpcWalkSimulatorView from './views/NpcWalkSimulator/NpcWalkSimulatorView';
import { isEmbedLocation } from './views/NpcWalkSimulator/embedView';
import GuidesView from './views/guides/content/GuidesView';
import NormalKnightGuide from './views/guides/content/NormalKnightGuide';
import StickyKnightGuide from './views/guides/content/StickyKnightGuide';
import PluginGuide from './views/guides/content/PluginGuide';
import PickpocketGuide from './views/guides/content/PickpocketGuide';
import OptimalSetupGuide from './views/guides/content/OptimalSetupGuide';
import MobileSetupGuide from './views/guides/content/MobileSetupGuide';
import SoloSetupGuide from './views/guides/content/SoloSetupGuide';
import ChatCommandsGuide from './views/guides/content/ChatCommandsGuide';
import InfoCorner from './components/InfoCorner';
import { colors, fontSerif } from './theme';
import { getBrandName } from './utils/brand';

type View =
  | { name: 'active' }
  | { name: 'user'; username: string }
  | { name: 'login' }
  | { name: 'forgot-password' }
  | { name: 'admin' }
  | { name: 'community' }
  | { name: 'settings' }
  | { name: 'bot' }
  | { name: 'dev' }
  | { name: 'gear' }
  | { name: 'gear-shared'; slug: string }
  | { name: 'simulator'; guideName?: string; readOnly?: boolean };

function viewToPath(view: View): string {
  switch (view.name) {
    case 'active': return '/';
    case 'user': return `/sessions/${encodeURIComponent(view.username)}`;
    case 'login': return '/login';
    case 'forgot-password': return '/forgot-password';
    case 'admin': return '/admin';
    case 'community': return '/communities';
    case 'settings': return '/account';
    case 'bot': return '/bot';
    case 'dev': return '/dev';
    case 'gear': return '/gear';
    case 'gear-shared': return `/gear/${encodeURIComponent(view.slug)}`;
    case 'simulator':
      if (view.readOnly) return window.location.pathname;
      return view.guideName ? `/tools/simulator/guide-scene/${encodeURIComponent(view.guideName)}` : '/tools/simulator';
  }
}

function pathToView(pathname: string): View {
  const sessionsMatch = pathname.match(/^\/sessions\/([^/]+)\/?$/);
  if (sessionsMatch) return { name: 'user', username: decodeURIComponent(sessionsMatch[1]) };

  const gearSharedMatch = pathname.match(/^\/gear\/([^/]+)\/?$/);
  if (gearSharedMatch) return { name: 'gear-shared', slug: decodeURIComponent(gearSharedMatch[1]) };

  const viewGuideMatch = pathname.match(/^\/tools\/(?:simulator|npc-walk)\/view\/guide\/([^/]+)\/?$/);
  if (viewGuideMatch) return { name: 'simulator', guideName: decodeURIComponent(viewGuideMatch[1]), readOnly: true };

  if (/^\/tools\/(?:simulator|npc-walk)\/view\/[^/]+\/?$/.test(pathname)) return { name: 'simulator', readOnly: true };

  const guideSceneMatch = pathname.match(/^\/tools\/(?:simulator|npc-walk)\/guide-scene\/([^/]+)\/?$/);
  if (guideSceneMatch) return { name: 'simulator', guideName: decodeURIComponent(guideSceneMatch[1]) };

  switch (pathname) {
    case '/login': return { name: 'login' };
    case '/forgot-password': return { name: 'forgot-password' };
    case '/admin': return { name: 'admin' };
    case '/communities': return { name: 'community' };
    case '/account': return { name: 'settings' };
    case '/bot': return { name: 'bot' };
    case '/dev': return { name: 'dev' };
    case '/gear': return { name: 'gear' };
    case '/tools/simulator':
    case '/tools/npc-walk': return { name: 'simulator' };
    default: return { name: 'active' };
  }
}

function introForView(view: View) {
  switch (view.name) {
    case 'active':
      return (
        <>
          Ardy Host tracks OSRS worlds in real time where mages are <strong>splashing the Knights of Ardougne</strong> —
          AFK-attacking them with a guaranteed-to-miss combat spell so the knights stay stuck in combat and never
          retaliate. That makes them safe to <strong>pickpocket for Thieving training</strong>: free, low-effort
          Thieving XP for anyone who shows up. Pick a live <strong>splash world</strong> below and start pickpocketing,
          or read the <a href="/guides/pickpocketing">full guide</a> if you're new to this, or browse{' '}
          <a href="/guides">all guides</a> for setting up your own splash spot.
        </>
      );
    case 'user':
      return (
        <>
          This is <strong>{view.username}</strong>'s splashing history — every past session, its duration, runes
          burned, and the rune-usage breakdown, archived once the session ends. If it's your own account, this is
          also where your <strong>runecraft/webhook stats</strong> accumulate over time.
        </>
      );
    case 'admin':
      return (
        <>
          Admin-only controls: manage every registered <strong>user</strong> and <strong>community</strong> in the
          system, promote or delete accounts, inspect archived sessions, and adjust community eligibility. Changes
          here affect other people's accounts directly.
        </>
      );
    case 'community':
      return (
        <>
          Set up and manage a <strong>splashing community</strong> — create webhooks, ranks, and the Discord bot
          integration that lets your members link accounts, post live splash sessions, and sync chat through the
          shared <strong>API token</strong>.
        </>
      );
    case 'settings':
      return (
        <>
          Your <strong>account settings</strong>: recovery email, splasher webhooks, chat-log size limits, and
          exporting/importing your local session data.
        </>
      );
    case 'bot':
      return (
        <>
          Invite the <strong>Splash Helper Discord bot</strong> to your server — it runs the setup wizard, links
          member accounts, opens tickets, and keeps a live embed of who's splashing in your community.
        </>
      );
    case 'gear':
    case 'gear-shared':
      return (
        <>
          Plan an <strong>equipment and inventory loadout</strong> for splashing: pick items for each slot and your
          inventory, and see the total <strong>bonuses, cost</strong> and whether the setup is{' '}
          <strong>splash-safe</strong> (a Magic Attack bonus low enough that your spell is guaranteed to miss). Save
          loadouts to your account, or share one with a link.
        </>
      );
    case 'simulator':
      return (
        <>
          This <strong>simulates how an OSRS NPC walks around its spawn</strong>, such as a Knight of Ardougne, and how it reacts
          when a player splashes it. Place NPCs (as many as you like, each with its own ranges), walls, doors, obstacles, players, blockers and splashers with the tools at the bottom (the Wall and Door brushes draw straight or diagonal pieces depending on how you drag, and walls can be full or low barriers you can cast spells over; players run two tiles a tick unless set to walk). Every edit is saved in your browser, then press
          Play to watch it tick by tick, or run thousands of ticks in the <strong>Heatmap run</strong> menu to see where it ends up and
          when a stuck NPC despawns. Scroll to zoom, drag with the right or middle button to pan, and hold Ctrl while clicking to erase.
          Rules follow <a href="https://osrs-docs.com/">osrs-docs.com</a> and the{' '}
          <a href="https://oldschool.runescape.wiki/w/Pathfinding">OSRS Wiki</a>; anything they leave open can be changed in the
          Rules menu.
        </>
      );
    default:
      return null;
  }
}

function guidePageForPath(pathname: string) {
  switch (pathname) {
    case '/guides': return <GuidesView />;
    case '/guides/normal-knight-setup': return <NormalKnightGuide />;
    case '/guides/sticky-knight-setup': return <StickyKnightGuide />;
    case '/guides/splash-helper-plugin': return <PluginGuide />;
    case '/guides/pickpocketing': return <PickpocketGuide />;
    case '/guides/optimal-setup': return <OptimalSetupGuide />;
    case '/guides/mobile-setup': return <MobileSetupGuide />;
    case '/guides/solo-setup': return <SoloSetupGuide />;
    case '/guides/chat-commands': return <ChatCommandsGuide />;
    default: return null;
  }
}

const SHOW_DISCORD_BOT_LINK = false;

const nav = {
  wrapper: {
    background: '#1c150f',
    padding: '0 1.5rem 0 0 ',
    display: 'flex',
    alignItems: 'center',
    gap: '0.35rem',
    height: 60,
  },
  brand: {
    fontFamily: fontSerif,
    color: colors.text,
    fontWeight: 700,
    fontSize: '1.15rem',
    marginRight: '1.5rem',
    letterSpacing: '-0.01em',
    whiteSpace: 'nowrap' as const,
  },
  btn: (active: boolean) => ({
    background: active ? colors.accent : 'transparent',
    border: 'none',
    borderRadius: 6,
    color: active ? '#fff' : colors.textMuted,
    padding: '0.4rem 0.85rem',
    cursor: 'pointer',
    fontSize: '0.875rem',
    fontFamily: fontSerif,
    fontWeight: 700,
    transition: 'background 0.15s, color 0.15s',
  }),
  right: { marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '0.6rem' },
  username: { color: colors.textFaint, fontSize: '0.8rem' },
  logoutBtn: {
    background: '#3e2816',
    border: `1px solid ${colors.borderStrong}`,
    borderRadius: 6,
    color: colors.textMuted,
    padding: '0.35rem 0.8rem',
    cursor: 'pointer',
    fontSize: '0.8rem',
  },
} as const;

function AppInner() {
  const { user, logout } = useAuth();

  const [view, setView] = useState<View>(() => pathToView(window.location.pathname));

  const navigate = useCallback((next: View) => {
    setView(next);
    const path = viewToPath(next);
    if (window.location.pathname !== path) {
      history.pushState(null, '', path);
    }
  }, []);

  useEffect(() => {
    function handlePopState() {
      if (window.location.pathname === '/setup' || window.location.pathname === '/reset-password' || window.location.pathname === '/verify-email') return;
      setView(pathToView(window.location.pathname));
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const [setupToken, setSetupToken] = useState<string | null>(() => {
    if (window.location.pathname !== '/setup') return null;
    return new URLSearchParams(window.location.search).get('token');
  });

  const [resetToken, setResetToken] = useState<string | null>(() => {
    if (window.location.pathname !== '/reset-password') return null;
    return new URLSearchParams(window.location.search).get('token');
  });

  const [verifyEmailTokenValue, setVerifyEmailTokenValue] = useState<string | null>(() => {
    if (window.location.pathname !== '/verify-email') return null;
    return new URLSearchParams(window.location.search).get('token');
  });

  const renderNav = (activeName: View['name'] | 'guides') => (
    <nav className={`main-nav${activeName === 'guides' ? ' main-nav--full-width' : ''}`} style={nav.wrapper}>
      <div className='logo-container'>
        <span style={nav.brand}>{getBrandName()}</span>
      </div>
      <div className='nav-items'>
        <button
          style={nav.btn(activeName === 'active')}
          onClick={() => navigate({ name: 'active' })}
          type="button"
        >
          Active
        </button>
        <button
          style={nav.btn(activeName === 'gear' || activeName === 'gear-shared')}
          onClick={() => navigate({ name: 'gear' })}
          type="button"
        >
          Gear Picker
        </button>
        <button
          style={nav.btn(activeName === 'simulator')}
          onClick={() => navigate({ name: 'simulator' })}
          type="button"
        >
          Simulator
        </button>
        {user && (
          <button
            style={nav.btn(activeName === 'user')}
            onClick={() => navigate({ name: 'user', username: user.username })}
            type="button"
          >
            Sessions
          </button>
        )}
        {user && (
          <button
            style={nav.btn(activeName === 'community')}
            onClick={() => navigate({ name: 'community' })}
            type="button"
          >
            Communities
          </button>
        )}
        {user?.isAdmin && (
          <button
            style={nav.btn(activeName === 'admin')}
            onClick={() => navigate({ name: 'admin' })}
            type="button"
          >
            Admin
          </button>
        )}
        {user && (
          <button
            style={nav.btn(activeName === 'settings')}
            onClick={() => navigate({ name: 'settings' })}
            type="button"
          >
            Account
          </button>
        )}
        {SHOW_DISCORD_BOT_LINK && (
          <button
            style={nav.btn(activeName === 'bot')}
            onClick={() => navigate({ name: 'bot' })}
            type="button"
          >
            Discord Bot
          </button>
        )}
        <a href="/guides" style={{ ...nav.btn(activeName === 'guides'), textDecoration: 'none', display: 'inline-block' }}>
          Guides
        </a>
        {import.meta.env.DEV && (
          <button
            style={nav.btn(activeName === 'dev')}
            onClick={() => navigate({ name: 'dev' })}
            type="button"
          >
            Dev
          </button>
        )}
      </div>

      <div style={nav.right}>
        {user ? (
          <>
            <span style={nav.username}>{user.username}</span>
            <button
              style={nav.logoutBtn}
              type="button"
              onClick={() => { logout(); navigate({ name: 'active' }); }}
            >
              Sign out
            </button>
          </>
        ) : (
          <button
            style={nav.btn(false)}
            type="button"
            onClick={() => navigate({ name: 'login' })}
          >
            Sign in
          </button>
        )}
      </div>
    </nav>
  );

  if (window.location.pathname === '/terms') return <TermsOfServiceView />;
  if (window.location.pathname === '/privacy') return <PrivacyPolicyView />;
  const guidePage = guidePageForPath(window.location.pathname);
  if (guidePage) {
    return (
      <div style={{ minHeight: '100vh', background: colors.bg }}>
        {renderNav('guides')}
        {guidePage}
      </div>
    );
  }

  if (window.location.pathname === '/guide') {
    history.replaceState(null, '', '/guides/pickpocketing');
    return (
      <div style={{ minHeight: '100vh', background: colors.bg }}>
        {renderNav('guides')}
        <PickpocketGuide />
      </div>
    );
  }

  if (setupToken) {
    return (
      <SetupAccountView
        setupToken={setupToken}
        onSuccess={() => {
          setSetupToken(null);
          navigate({ name: 'active' });
        }}
      />
    );
  }

  if (resetToken) {
    return (
      <ResetPasswordView
        resetToken={resetToken}
        onSuccess={() => {
          setResetToken(null);
          navigate({ name: 'active' });
        }}
      />
    );
  }

  if (verifyEmailTokenValue) {
    return (
      <VerifyEmailView
        verifyToken={verifyEmailTokenValue}
        onDone={() => {
          setVerifyEmailTokenValue(null);
          navigate({ name: user ? 'settings' : 'login' });
        }}
      />
    );
  }

  if (view.name === 'login') {
    return (
      <LoginView
        onSuccess={() => navigate({ name: 'active' })}
        onForgotPassword={() => navigate({ name: 'forgot-password' })}
      />
    );
  }

  if (view.name === 'forgot-password') {
    return (
      <ForgotPasswordView onBack={() => navigate({ name: 'login' })} />
    );
  }

  if (view.name === 'simulator' && view.readOnly && isEmbedLocation()) {
    return <NpcWalkSimulatorView readOnly embedded />;
  }

  return (
    <div style={{ minHeight: '100vh', background: colors.bg }}>
      {renderNav(view.name)}

      {!(view.name === 'simulator' && view.readOnly) && introForView(view) && <InfoCorner key={view.name}>{introForView(view)}</InfoCorner>}

      {view.name === 'active' && (
        <AllSplashersView onSelectUser={(username) => navigate({ name: 'user', username })} />
      )}
      {view.name === 'user' && (
        <UserView
          username={view.username}
          onBack={() => navigate({ name: 'active' })}
          onLoginRequired={() => navigate({ name: 'login' })}
        />
      )}
      {view.name === 'admin' && (
        <AdminView onSelectUser={(username) => navigate({ name: 'user', username })} />
      )}
      {view.name === 'community' && <CommunityView />}
      {view.name === 'settings' && <AccountSettingsView />}
      {view.name === 'bot' && <DiscordBotView />}
      {view.name === 'dev' && <DevSessionsPanel />}
      {view.name === 'gear' && <GearPickerView />}
      {view.name === 'gear-shared' && <GearPickerView initialSlug={view.slug} readOnly />}
      {view.name === 'simulator' && <NpcWalkSimulatorView readOnly={view.readOnly} />}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppInner />
    </AuthProvider>
  );
}
