import { useState, type ReactNode } from 'react';
import { colors, fontSerif } from '../../../theme';
import GuideShell from '../components/GuideShell';
import { CodeBlockList, type CodeBlockEntry } from '../components/CodeBlockList';
import { gs } from '../style/guideTheme';
import { useGuideMeta } from '../hooks/useGuideMeta';
import { LinkPreview } from '../components/LinkPreview';
import GuideSimulator from '../components/GuideSimulator';

interface Step {
  title: string;
  body: ReactNode;
}

interface Variant {
  id: string;
  label: string;
  requirements: ReactNode[];
  steps: Step[];
  tilePacks: CodeBlockEntry[];
  setupSim: ReactNode;
}

const bindTilePacks = (): CodeBlockEntry[] => [
  {
    title: 'Numbered Tiles',
    code: '[{"regionId":10547,"regionX":45,"regionY":52,"z":0,"color":"#FFDFDFDF","label":"1."},{"regionId":10547,"regionX":43,"regionY":52,"z":0,"color":"#FFDFDFDF","label":"2."},{"regionId":10547,"regionX":45,"regionY":51,"z":0,"color":"#FFDFDFDF","label":"3."},{"regionId":10547,"regionX":48,"regionY":50,"z":0,"color":"#FFDFDFDF","label":"4."},{"regionId":10547,"regionX":45,"regionY":34,"z":0,"color":"#FFFFFFFF","label":"Knight Spawn"},{"regionId":10547,"regionX":47,"regionY":51,"z":0,"color":"#FFFF0000","label":"Do not"},{"regionId":10547,"regionX":48,"regionY":51,"z":0,"color":"#FFFF0000","label":"stand here"}]'
  },
  {
    title: 'Text Tiles',
    code: '[{"regionId":10547,"regionX":45,"regionY":52,"z":0,"color":"#FFDFDFDF","label":"1. Start"},{"regionId":10547,"regionX":43,"regionY":52,"z":0,"color":"#FFDFDFDF","label":"2. Stand here"},{"regionId":10547,"regionX":45,"regionY":51,"z":0,"color":"#FFDFDFDF","label":"3. Cast bind \u0026 close door"},{"regionId":10547,"regionX":48,"regionY":50,"z":0,"color":"#FFDFDFDF","label":"4. Stand here"},{"regionId":10547,"regionX":45,"regionY":34,"z":0,"color":"#FFFFFFFF","label":"Knight Spawn"},{"regionId":10547,"regionX":47,"regionY":51,"z":0,"color":"#FFFF0000","label":"Do not"},{"regionId":10547,"regionX":48,"regionY":51,"z":0,"color":"#FFFF0000","label":"stand here"}]'
  },
];
const spearTilePacks = (): CodeBlockEntry[] => [
  {
    title: 'Numbered Tiles',
    code: '[{"regionId":10547,"regionX":45,"regionY":51,"z":0,"color":"#FFFFFFFF","label":"3."},{"regionId":10547,"regionX":43,"regionY":52,"z":0,"color":"#FFFFFFFF","label":"2."},{"regionId":10547,"regionX":46,"regionY":53,"z":0,"color":"#FFFFFFFF","label":"4."},{"regionId":10547,"regionX":45,"regionY":52,"z":0,"color":"#FFFFFFFF","label":"1."},{"regionId":10547,"regionX":45,"regionY":53,"z":0,"color":"#FFFFFFFF","label":"5."},{"regionId":10547,"regionX":45,"regionY":34,"z":0,"color":"#FFFFFFFF","label":"Knight Spawn"},{"regionId":10547,"regionX":47,"regionY":51,"z":0,"color":"#FFFF0000","label":"Do not"},{"regionId":10547,"regionX":48,"regionY":51,"z":0,"color":"#FFFF0000","label":"stand here"}]'
  },
  {
    title: 'Text Tiles',
    code: '[{"regionId":10547,"regionX":45,"regionY":51,"z":0,"color":"#FFFFFFFF","label":"3. Walk here>Spec knight"},{"regionId":10547,"regionX":43,"regionY":52,"z":0,"color":"#FFFFFFFF","label":"2. Walk here"},{"regionId":10547,"regionX":46,"regionY":53,"z":0,"color":"#FFFFFFFF","label":"4. Walk here>Close Door"},{"regionId":10547,"regionX":45,"regionY":52,"z":0,"color":"#FFFFFFFF","label":"1. Stand here"},{"regionId":10547,"regionX":45,"regionY":53,"z":0,"color":"#FFFFFFFF","label":"5. Walk under"},{"regionId":10547,"regionX":45,"regionY":34,"z":0,"color":"#FFFFFFFF","label":"Knight Spawn"},{"regionId":10547,"regionX":47,"regionY":51,"z":0,"color":"#FFFF0000","label":"Do not"},{"regionId":10547,"regionX":48,"regionY":51,"z":0,"color":"#FFFF0000","label":"stand here"}]'
  },
];
const noreqTilePacks = (): CodeBlockEntry[] => [
  {
    title: 'Numbered Tiles',
    code: '[{"regionId":10547,"regionX":45,"regionY":51,"z":0,"color":"#FFFFFFFF","label":"3."},{"regionId":10547,"regionX":43,"regionY":52,"z":0,"color":"#FFFFFFFF","label":"2."},{"regionId":10547,"regionX":46,"regionY":53,"z":0,"color":"#FFFFFFFF","label":"4."},{"regionId":10547,"regionX":45,"regionY":52,"z":0,"color":"#FFFFFFFF","label":"1."},{"regionId":10547,"regionX":45,"regionY":53,"z":0,"color":"#FFFFFFFF","label":"5."},{"regionId":10547,"regionX":45,"regionY":34,"z":0,"color":"#FFFFFFFF","label":"Knight Spawn"},{"regionId":10547,"regionX":47,"regionY":51,"z":0,"color":"#FFFF0000","label":"Do not"},{"regionId":10547,"regionX":48,"regionY":51,"z":0,"color":"#FFFF0000","label":"stand here"}]'
  },
  {
    title: 'Text tiles',
    code: '[{"regionId":10547,"regionX":45,"regionY":51,"z":0,"color":"#FFFFFFFF","label":"3. Walk here"},{"regionId":10547,"regionX":43,"regionY":52,"z":0,"color":"#FFFFFFFF","label":"2. Walk here"},{"regionId":10547,"regionX":46,"regionY":53,"z":0,"color":"#FFFFFFFF","label":"4. Walk here>Close Door"},{"regionId":10547,"regionX":45,"regionY":52,"z":0,"color":"#FFFFFFFF","label":"1/3. Stand here"},{"regionId":10547,"regionX":45,"regionY":53,"z":0,"color":"#FFFFFFFF","label":"5. Walk under"},{"regionId":10547,"regionX":45,"regionY":34,"z":0,"color":"#FFFFFFFF","label":"Knight Spawn"},{"regionId":10547,"regionX":47,"regionY":51,"z":0,"color":"#FFFF0000","label":"Do not"},{"regionId":10547,"regionX":48,"regionY":51,"z":0,"color":"#FFFF0000","label":"stand here"}]'
  },
];

const variants: Variant[] = [
  {
    id: 'bind',
    label: 'Bind method',
    requirements: [
      <>Level 55 <strong>Thieving</strong>, or higher.</>,
      <>Level 20 <strong>Magic</strong>, or higher.</>,
      <>Runes for Bind ( <strong>2x</strong> nature | <strong>3x</strong> water | <strong>3x</strong> earth ).</>,
    ],
    steps: [
      { title: 'Step 1', body: <>Get aggro from the knight at <span style={gs.tile}>Knight spawn</span></> },
      { title: 'Step 2', body: <>Stand on <span style={gs.tile}>1</span> and wait for the knight to attack you.</> },
      { title: 'Step 3', body: <>Stand on <span style={gs.tile}>2</span></> },
      { title: 'Step 4', body: <>Stand on <span style={gs.tile}>3</span>  and cast <strong>Bind</strong> on the knight.</> },
      { title: 'Step 5', body: <>Click the door to close it and run to <span style={gs.tile}>4</span></> },
    ],
    tilePacks: bindTilePacks(),
    setupSim: <GuideSimulator
                guideName="bind-setup"
                height={420}
                tilePacks={bindTilePacks().map(({ title, code }) => ({ name: title, code }))}/>
  },
  {
    id: 'dspear',
    label: 'Dragon Spear',
    requirements: [
      <>Level 55 <strong>Thieving</strong></>,
      <>Level 60 <strong>Attack</strong></>,
      <>A dragon spear</>
    ],
    steps: [
      { title: 'Step 1', body: <>Get aggro from the knight at <span style={gs.tile}>Knight spawn</span></> },
      { title: 'Step 2', body: <>Stand on <span style={gs.tile}>1</span> and wait for the knight to attack you.</> },
      { title: 'Step 3', body: <>Stand on <span style={gs.tile}>2</span>.</> },
      { title: 'Step 4', body: <>Stand on <span style={gs.tile}>3</span>, equip the dragon spear, activate the special attack and attack the knight.</> },
      { title: 'Step 5', body: <>Immediately after pushing the knight, click <span style={gs.tile}>4</span> and then click the door to close it.</> },
      { title: 'Step 6', body: <>Wait for the knight to walk to the two southern most tiles.</> },
    ],
    tilePacks: spearTilePacks(),
    setupSim: <GuideSimulator
                guideName="spear-setup"
                height={420}
                tilePacks={spearTilePacks().map(({ title, code }) => ({ name: title, code }))}/>
  },
  {
    id: 'noreq',
    label: 'No requirements',
    requirements: [
      <>Level 55 <strong>Thieving</strong>, or higher.</>,
    ],
    steps: [
      { title: 'Step 1', body: <>Get aggro from the knight at <span style={gs.tile}>Knight spawn</span></> },
      { title: 'Step 2', body: <>With the knight aggroed, stand on <span style={gs.tile}>1</span></> },
      { title: 'Step 3', body: <>Walk to <span style={gs.tile}>2</span></> },
      { title: 'Step 4', body: <>Walk to <span style={gs.tile}>3</span></> },
      { title: 'Step 5', body: <>Walk under the knight on <span style={gs.tile}>4</span></> },
      { title: 'Step 6', body: <>If the knight moves north to <span style={gs.tile}>5</span> then click <span style={gs.tile}>4</span> and immediately close the door</> },
      { title: 'Step 7', body: <>Walk to <span style={gs.tile}>5</span> and wait for the knight to walk to the two southern most tiles in the room.</> },
    ],
    tilePacks: noreqTilePacks(),
    setupSim: <GuideSimulator
                guideName="noreq-setup"
                height={420}
                tilePacks={noreqTilePacks().map(({ title, code }) => ({ name: title, code }))}/>
  },
];

const tabStyles = {
  list: { ...gs.row, marginBottom: '1.25rem' },
  tab: {
    background: colors.panel,
    border: `1px solid ${colors.borderStrong}`,
    borderRadius: 8,
    padding: '0.5rem 0.95rem',
    color: colors.textMuted,
    fontFamily: fontSerif,
    fontSize: '0.85rem',
    fontWeight: 700,
    cursor: 'pointer',
  },
  tabActive: {
    background: colors.accentSoft,
    border: `1px solid ${colors.accent}`,
    color: colors.accentText,
  },
} as const;

export default function SoloSetupGuide() {
  const [activeId, setActiveId] = useState(variants[0].id);
  const active = variants.find((v) => v.id === activeId) ?? variants[0];

  useGuideMeta({
    title: 'Solo / AFK Pickpocketing Setup for Ardougne Knights | Ardy Host',
    description: 'A step-by-step guide to trapping a Knight of Ardougne for pickpocketing. Great for 95+ thieving',
    path: '/guides/solo-setup',
  });

  return (
    <GuideShell>
      <div style={{ ...gs.container, padding: '2.5rem 0 4rem' }}>
        <a href="/guides" style={gs.back}>&larr; Guides</a>
        <h1 style={gs.heading}>Solo Pickpocketing Setup</h1>
        <p style={gs.updated}>
          No FC's or CC's to join, no alts needed, no complicated setup to do — just you, a knight, and thieving XP gains.
        </p>

        <p style={gs.intro}>
          There's three ways of setting up. Of which <strong>Bind</strong> is probably the easiest, unless you're a skiller.
          <br />
          The Dragon Spear method is the one you're most likely to be familiar with.
          <br />
          Lastly there is the No Requirements setup for the skillers amongst us, but it can be a bit of a struggle to get right, as it relies on RNG.
        </p>

        <div style={gs.note}>
          The solo setup is great for people with 95 <strong>Thieving</strong>, or higher. Or mobile players that lag at densely populated worlds
        </div>

        <div role="tablist" aria-label="Setup variant" style={tabStyles.list}>
          {variants.map((v) => {
            const isActive = v.id === active.id;
            return (
              <button
                key={v.id}
                type="button"
                role="tab"
                id={`tab-${v.id}`}
                aria-selected={isActive}
                aria-controls={`panel-${v.id}`}
                onClick={() => setActiveId(v.id)}
                style={isActive ? { ...tabStyles.tab, ...tabStyles.tabActive } : tabStyles.tab}
              >
                {v.label}
              </button>
            );
          })}
        </div>

        <div role="tabpanel" id={`panel-${active.id}`} aria-labelledby={`tab-${active.id}`}>
          <h2 style={gs.h2}>What you need</h2>
          <hr style={gs.hr}/>
          <ul style={gs.ul}>
            {active.requirements.map((requirement, i) => (
              <li key={i} style={gs.li}>{requirement}</li>
            ))}
          </ul>

          <h2 style={gs.h2}>Guide Sim</h2>
          <hr style={gs.hr}/>
          {active.setupSim}

          <h2 style={gs.h2}>Step-by-step guide</h2>
          <div style={gs.stepList}>
            {active.steps.map((s, i) => (
              <div key={i} style={gs.step}>
                <div style={gs.stepNum}>{i + 1}</div>
                <div>
                  <div style={gs.stepTitle}>{s.title}</div>
                  <div style={gs.stepBody}>{s.body}</div>
                </div>
              </div>
            ))}
          </div>

          <h2 style={gs.h2}>Tile packs</h2>
          <hr style={gs.hr}/>
          <p>
            To import these tiles, it's recommended to use the <LinkPreview href='https://runelite.net/plugin-hub/show/tile-packs' style={gs.a}>Tile Packs</LinkPreview> plugin. They have a great guide on how to use it and how to add custom packs.
            <br />
            
          </p>
          <div style={gs.note}>
            You can also import markers by right-clicking the world icon on your minimap, and selecting <strong>Import Ground Markers</strong>.
            This is however not recommended, because these tile markers can not be toggled or easily removed.
          </div>
          <CodeBlockList blocks={active.tilePacks} />
        </div>

        <h2 style={gs.h2}>Related</h2>
        <p style={gs.p}>
          On your phone? See the <a style={gs.a} href="/guides/mobile-setup">mobile setup guide</a>.
          Chasing GP/hour instead of AFK time? See the{' '}
          <a style={gs.a} href="/guides/optimal-setup">optimal setup guide</a>.
        </p>

        <p style={{ ...gs.p, marginTop: '2rem' }}>
          Back to <a style={gs.a} href="/guides">all guides</a>.
        </p>
      </div>
    </GuideShell>
  );
}
