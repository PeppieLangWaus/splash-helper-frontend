import GuideShell from '../components/GuideShell';
import { gs } from '../style/guideTheme';
import { useGuideMeta } from '../hooks/useGuideMeta';
import ReqItem from '../components/ReqItem';
import { CodeBlockList, type CodeBlockEntry } from '../components/CodeBlockList';
import { LinkPreview } from '../components/LinkPreview';
import GuideGearPanel from '../../../components/gearpicker/GuideGearPanel';
import ExplvMap from '../components/ExplvMap';

const GEAR_SLUG = '4mTwZBoz';

const pathPoints = [
  { x: 2653, y: 3302 }, { x: 2653, y: 3302 } ,{ x: 2653, y: 3304 },
  { x: 2652, y: 3305 }, { x: 2648, y: 3305 } ,{ x: 2648, y: 3304 },
  { x: 2647, y: 3303 }, { x: 2645, y: 3303 } ,{ x: 2644, y: 3302 },
  { x: 2644, y: 3296 }, { x: 2645, y: 3296 } ,{ x: 2645, y: 3290 },
  { x: 2644, y: 3289 }, { x: 2644, y: 3284 } ,{ x: 2652, y: 3284 },
  { x: 2654, y: 3286 }, { x: 2654, y: 3287 }
];

const steps = [
  {
    title: 'Aggro the knight',
    body: <>
      Look around the <strong>Knight Spawn</strong> tile for a male knight. <br />
      If you cant find it kill the first one you see and see if it spawns at the tile
     </>,
  },
  {
    title: 'Lure into bank',
    body: <>
      <ExplvMap
        centre={{ x: 2655, y: 3297, plane: 0 }}
        zoom={8}
        showControls={false}
        showLabels={false}
        height={200}
        width={400}
        paths={[{ positions: pathPoints, color: '#8b1019', opacity: 1, weight: 5}]}
        description='Where to go from Ardougne Teleport'
      />
    </>,
  },
  {
    title: 'Push knight into corner',
    body: '',
  },
];

const setupTilesNumbered = '[{"regionId":10547,"regionX":30,"regionY":23,"z":0,"color":"#FFDFDFDF","label":"1."},{"regionId":10547,"regionX":29,"regionY":22,"z":0,"color":"#FFDFDFDF","label":"2."},{"regionId":10547,"regionX":31,"regionY":22,"z":0,"color":"#FFDFDFDF","label":"3."},{"regionId":10547,"regionX":29,"regionY":36,"z":0,"color":"#FFDFDFDF","label":"Knight Spawn"}]';

const setupTilesText = '[{"regionId":10547,"regionX":30,"regionY":23,"z":0,"color":"#FFDFDFDF","label":"1. Splash Knight"},{"regionId":10547,"regionX":29,"regionY":22,"z":0,"color":"#FFDFDFDF","label":"2. Walk here & dspear knight"},{"regionId":10547,"regionX":31,"regionY":22,"z":0,"color":"#FFDFDFDF","label":"3. Walk here & splash knight"},{"regionId":10547,"regionX":29,"regionY":36,"z":0,"color":"#FFDFDFDF","label":"Knight Spawn"}]';

const tiles: CodeBlockEntry[] = [
  { title: "Numbered Tiles", code: setupTilesNumbered},
  { title: "Text Tiles", code: setupTilesText},
];

export default function NormalKnightGuide() {
  useGuideMeta({
    title: 'Normal Knight Setup Guide (South Ardougne Bank) | Ardy Host',
    description: 'How to set up a normal (non-sticky) Knight of Ardougne splash spot near South Ardougne bank — gear, spell choice, and finding what knight to aggro.',
    path: '/guides/normal-knight-setup',
  });

  // TODO: Write normal knight setup
  return (
    <GuideShell>
      <div style={{ ...gs.container, padding: '2.5rem 0 4rem' }}>
        <a href="/guides" style={gs.back}>&larr; Guides</a>
        <h1 style={gs.heading}>Setting Up a Normal Knight at South Ardougne Bank</h1>
        <p style={gs.updated}>
          The quick and easy set up; no alts needed. It does move a lot though.
        </p>

        <p style={gs.intro}>
          This is the setup you want to use if you're just splashing for yourself, or when just starting out with splashing. <br />
          It's an easy setup and will do just fine if there isn't a lot of people.
        </p>

        <div style={gs.note}>
          Want to have a knight that moves much less? Check out the {' '}
          <a style={gs.a} href="/guides/sticky-knight-setup">sticky knight setup guide</a> — tougher
          setup, but much better for the thieves.
        </div>

        <h2 style={gs.h2}>Requirements</h2>
        <ul style={gs.ul}>
          <li style={gs.li}>Be on the standard spellbook.</li>
          <li style={gs.li}>Runes to cast the spell of your choosing.</li>
          <li style={gs.li}><strong>-64 magic attack</strong> bonus, or lower.</li>
          <ReqItem optional>Dragon spear (<strong>60 Attack</strong>)</ReqItem>
        </ul>

        <h2 style={gs.h2}>Gear & Inventory</h2>
        <div style={{ ...gs.row, alignItems: 'flex-start' }}>
          <GuideGearPanel mode='equipment' slug={GEAR_SLUG} />
          <GuideGearPanel mode='inventory' slug={GEAR_SLUG} />
        </div>

        <h2 style={gs.h2}>Step-by-step Guide</h2>
        <div style={gs.stepList}>
          {steps.map((s, i) => (
            <div key={s.title} style={gs.step}>
              <div style={gs.stepNum}>{i + 1}</div>
              <div>
                <div style={gs.stepTitle}>{s.title}</div>
                <div style={gs.stepBody}>{s.body}</div>
              </div>
            </div>
          ))}
        </div>

        <h2 style={gs.h2}>Keeping it going</h2>
        <p style={gs.p}>
          The Splash Helper plugin's combat idle timer is built for exactly this — it counts down
          from the moment you attack the knight and warns you before the fight could time out, so
          you don't come back from an AFK break to find it's wandered off. See the{' '}
          <a style={gs.a} href="/guides/splash-helper-plugin">plugin guide</a> to set it up.
        </p>
        <p style={gs.p}>
          If you'd rather skip finding your own spot entirely, you don't have to set anything up —{' '}
          <a style={gs.a} href="/">check Ardy Host's live list</a> for a knight someone else is
          already splashing and just start pickpocketing.
        </p>

        <h2 style={gs.h2}>Letting others pickpocket while you splash</h2>
        <p style={gs.p}>
          Once your knight is stuck and splashing, you're not losing anything by letting thieves
          pickpocket it — you still get full Magic XP either way. If you want your world to show up
          on Ardy Host's live list automatically, turn on the{' '}
          <a style={gs.a} href="/guides/splash-helper-plugin">Splash Helper plugin's</a> Server Sync
          option.
        </p>

        <h2 style={gs.h2}>Tile packs</h2>
        <p style={gs.p}>
          To import these tiles, it's recommended to use the <LinkPreview href='https://runelite.net/plugin-hub/show/tile-packs' style={gs.a}>Tile Packs</LinkPreview> plugin. They have a great guide on how to use it and how to add custom packs.
          <br />
          
        </p>
        <div style={gs.note}>
          You can also import markers by right-clicking the world icon on your minimap, and selecting <strong>Import Ground Markers</strong>.
          This is however not recommended, because these tile markers can not be toggled or easily removed.
        </div>
        <CodeBlockList blocks={tiles} />

        <p style={{ ...gs.p, marginTop: '2rem' }}>
          Back to <a style={gs.a} href="/guides">all guides</a>.
        </p>
      </div>
    </GuideShell>
  );
}
