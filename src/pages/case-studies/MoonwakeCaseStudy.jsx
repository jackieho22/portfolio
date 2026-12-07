import { useRef } from 'react'
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react'
import CaseStudyLayout, { ACCENTS, Section } from '../../components/case-study/CaseStudyLayout.jsx'
import { CaseStudyHeader, CaseVideo, Columns, Em, Flows, Key, Paras, Stats, Step } from '../../components/case-study/parts.jsx'
import PageTransition from '../../components/PageTransition.jsx'
import { getProject } from '../../data/projects.js'

const TOC = [
  { id: 'basically', label: 'basically' },
  { id: 'context', label: 'context' },
  { id: 'problem', label: 'problem' },
  { id: 'goals', label: 'goals' },
  { id: 'process', label: 'process' },
  { id: 'final-product', label: 'final product' },
  { id: 'impact', label: 'impact' },
  { id: 'reflection', label: 'reflection' },
]

const CHIPS = ['figma', 'redesign', 'claude']

const STATS = [
  { label: 'timeline', value: '2 weeks' },
  { label: 'role', value: 'ui/ux designer' },
  { label: 'tools', value: 'figma, claude code' },
]

// What a first-time customer asks at the counter, and how I answer.
const CONVERSATION = [
  ['what should i try?', 'what are you used to tasting?'],
  ['what kinds of coffee are there?', 'we have these single-origin coffees on rotation right now!'],
  ['where’s the coffee from?', 'they come from various family-owned farms!'],
]

const w = (name) => ({
  video: { webm: `/moonwake/${name}.webm`, mp4: `/moonwake/${name}.mp4` },
  poster: `/moonwake/${name}-poster.jpg`,
})

// Each bubble swells a little as the conversation scrolls through view (0.94 → 1.04), one after another,
// growing from its tail corner. Tied straight to scroll; reduced motion: no scaling.
function Bubble({ progress, still, index, count, side, children }) {
  const start = 0.1 + (index / count) * 0.35
  const scale = useTransform(progress, [start, start + 0.3], [0.94, 1.04])
  return (
    <motion.p
      className={`imsg imsg-${side}`}
      style={still ? undefined : { scale, transformOrigin: side === 'left' ? '0% 100%' : '100% 100%' }}
    >
      {children}
    </motion.p>
  )
}

function Conversation() {
  const ref = useRef(null)
  const reduced = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const count = CONVERSATION.length * 2
  return (
    <div ref={ref} role="list" aria-label="A first-time customer’s questions at the counter, and my answers" className="mt-8 flex flex-col px-2 sm:pl-12 sm:pr-4">
      {CONVERSATION.map(([question, answer], pair) => (
        <div key={question} role="listitem" className={`flex flex-col gap-1.5 ${pair ? 'mt-6' : ''}`}>
          <Bubble progress={scrollYProgress} still={reduced} index={pair * 2} count={count} side="left">
            {question}
          </Bubble>
          <Bubble progress={scrollYProgress} still={reduced} index={pair * 2 + 1} count={count} side="right">
            {answer}
          </Bubble>
        </div>
      ))}
    </div>
  )
}

function Check() {
  return (
    <svg viewBox="0 0 14 14" className="size-[0.8125rem] shrink-0" aria-hidden="true">
      <path d="M2.5 7.4 5.6 10.4 11.5 3.8" fill="none" stroke="#4C9A5B" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
function Cross() {
  return (
    <svg viewBox="0 0 14 14" className="size-[0.8125rem] shrink-0" aria-hidden="true">
      <path d="M3.5 3.5 10.5 10.5M10.5 3.5 3.5 10.5" fill="none" stroke="#D2544A" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function Verdict({ ok, children }) {
  return (
    <span className="flex items-center gap-1.5 text-muted">
      {ok ? <Check /> : <Cross />}
      {children}
      <span className="sr-only">{ok ? ': yes' : ': no'}</span>
    </span>
  )
}

function AudienceCaption({ label, firstTime, regulars, className = '' }) {
  return (
    <p className={`flex flex-col items-center gap-1.5 self-start font-mono text-xs ${className}`}>
      <span className="text-faint">{label}</span>
      <Verdict ok={firstTime}>First-time</Verdict>
      <Verdict ok={regulars}>Regulars</Verdict>
    </p>
  )
}

// Before → after, as wide as the step's paragraph (same indent). Images on one row with the arrow centred
// between them, captions underneath; on phones it stacks: before, its caption, ↓, after, its caption.
function BeforeAfter() {
  const img = 'aspect-[265/178] w-full rounded-[5px] object-cover'
  return (
    <div className="mt-8 pl-10">
      <p className="text-center font-mono text-xs text-muted">One label change shifted the section from guiding one audience to welcoming both</p>
      <div className="mt-5 grid items-center gap-x-4 gap-y-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <img
          src="/moonwake/before-staff-picks.png"
          alt="Before: a section titled “Our Staff Picks” with two coffee cards."
          loading="lazy"
          className={`${img} sm:col-start-1 sm:row-start-1`}
        />
        <AudienceCaption label="Before" firstTime regulars={false} className="sm:col-start-1 sm:row-start-2" />
        <svg viewBox="0 0 36 14" className="mx-auto my-1 w-8 rotate-90 text-muted sm:col-start-2 sm:row-start-1 sm:my-0 sm:rotate-0" aria-hidden="true">
          <path d="M1 7h32M27 2l6 5-6 5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <img
          src="/moonwake/after-months-roasts.png"
          alt="After: the same section retitled “This Month’s Roasts”, with the same coffee cards."
          loading="lazy"
          className={`${img} sm:col-start-3 sm:row-start-1`}
        />
        <AudienceCaption label="After" firstTime regulars className="sm:col-start-3 sm:row-start-2" />
      </div>
      <p className="mx-auto mt-6 max-w-[30rem] text-center font-mono text-xs leading-relaxed text-muted">
        *note: recommendations moved to the ‘Ask a Barista’ quiz. I decided not to take away guidance from newcomers, just
        gave it a better home.
      </p>
    </div>
  )
}

const FLOWS = [
  {
    title: 'Home Page Flow',
    body: [
      'A more compact home page gets shoppers to the right coffee faster by reorganizing the page around how people actually shop. The five series became compact cards, each describing taste in plain language.',
      'This Month’s Roasts shows the rotating selection of beans to keep customers updated. Hovering a roast brings its tasting notes to life.',
    ],
    media: (
      <CaseVideo
        {...w('homepage-flow-web')}
        frame="browser"
        aspect="1280 / 800"
        playbackRate={1.6}
        label="Screen recording of the redesigned Moonwake home page: scrolling through the series cards and This Month’s Roasts, with tasting notes appearing on hover."
      />
    ),
  },
  {
    title: 'Ask A Barista',
    body: [
      'This was the biggest change in the redesign, and the one closest to my work behind the bar. Online, the conversation between the barista and the customer didn’t exist.',
      'A short quiz built on the questions I actually ask at the counter. Each answer narrows Moonwake’s rotating catalog until the customer gets personal recommendations. Instead of decoding the menu alone, first-time visitors get guided to a coffee they’re likely to enjoy.',
    ],
    media: (
      <CaseVideo
        {...w('barista-flow-web')}
        frame="browser"
        aspect="1280 / 800"
        label="Screen recording of the Ask a Barista quiz: answering questions about how you brew and what you like, then getting three coffee recommendations."
      />
    ),
  },
]

export default function MoonwakeCaseStudy({ project }) {
  return (
    <PageTransition className="font-display">
      <CaseStudyLayout
        toc={TOC}
        back={{ pathname: '/', state: { toCard: project.slug } }}
        accent={ACCENTS.moonwake}
        next={getProject('fitcheck')}
      >
        <CaseStudyHeader project={project} chips={CHIPS} title="Homepage Redesign | Moonwake Coffee Roasters" />

        <Section id="basically" title="so basically...">
          <p className="text-lead text-black">
            Moonwake Coffee Roasters’ site greets new customers with rotating, origin-heavy coffee and no clear way to
            choose. As a current barista there, a question I’m almost always met with is “what coffee would you
            recommend?” So I redesigned the home page around how we actually help them at the counter, bringing that moment
            online and turning 20+ coffee choices into 3 personal picks.
          </p>
          <Stats items={STATS} background="#BEE9FC" />
        </Section>

        <Section id="context" title="context">
          <Columns
            left={
              <p className="text-black">
                Specialty coffee doesn’t start at the drink. Before that, it’s a menu most people don’t know how to read.
              </p>
            }
            right={
              <p className="text-muted">
                This redesign came to be behind the register at Moonwake, where I watch first-time customers stare at our
                coffee wall of Geshas and anaerobic washes, then turn to me and ask “What do you recommend?” They don’t want
                a lesson on processing methods, but rather help narrowing down the coffees they may like. Online, there’s
                no barista to ask.
              </p>
            }
          />
        </Section>

        <Section id="problem" title="problem">
          <Paras className="text-case text-muted">
            <p>
              First-time visitors to Moonwake’s website are overwhelmed by a large, jargon-heavy selection and have no
              guidance for choosing a coffee they enjoy.
            </p>
            <p>Also, modifying the online shopping experience to make it more digestible and avoid “endless scrolling”.</p>
          </Paras>
          <figure className="mt-[clamp(2rem,4vw,3rem)]">
            <CaseVideo
              {...w('og-moonwake-cropped')}
              frame="plain"
              aspect="1280 / 650"
              label="Screen recording of Moonwake’s current home page: scrolling past rows of coffees grouped by series, each named after its farm, variety and process."
            />
            <figcaption className="mt-3 text-center font-mono text-xs text-muted">Moonwake’s current home page.</figcaption>
          </figure>
        </Section>

        <Section id="goals" title="goals">
          <Columns
            left={
              <Paras className="text-muted">
                <p>
                  <Key>To give</Key> first-time visitors a clear place to start.
                </p>
                <p>
                  <Key>To shop</Key> by taste, not technical terms.
                </p>
                <p>
                  <Key>To bring</Key> the Moonwake experience online.
                </p>
              </Paras>
            }
            right={
              <Paras className="text-black">
                <p>
                  The goal wasn’t to simplify Moonwake into something it isn’t. Origin, varietal, and process are central to
                  the brand, and many regulars shop specifically for a certain farm.
                </p>
                <p>
                  The redesign adds an easier first layer, with flavor notes, plain-language series and a barista quiz, so
                  newcomers have a way in without losing the depth regulars come for.
                </p>
              </Paras>
            }
          />
        </Section>

        <Section id="process" title="process + dialing in">
          <Step n="01" title="The Starting Point">
            <Paras>
              <p>
                My first instinct was to keep the home page and just make it look better. But a cleaner catalog is still a
                catalog. The live site showed 24 coffees across five series, each named after its farm, variety and process,
                with no clear place to start. For me, this redesign is more for the first-time visitors who are curious about
                specialty coffee but don’t speak the language. They are the customers I meet on a daily basis.
              </p>
              <p>
                The real issue wasn’t the visuals, it was that first-time visitors had nowhere to start. At the counter, no
                one reads the whole menu. They ask what I’d recommend.
              </p>
            </Paras>
          </Step>

          <Step n="02" title="Structuring the Experience" after={<Conversation />}>
            <p>With the user and focus defined, I built the home page around the questions a new customer asks in the cafe:</p>
          </Step>

          <Step n="03" title="Designing for Both Audiences" after={<BeforeAfter />}>
            <p>
              Simplifying came with a risk. Origin, farm and process are central to Moonwake’s identity, and regulars shop
              for exactly those details. Rather than hiding them, I layered the information: taste and flavor lead for
              newcomers, while full producer names, origins and farmer photos stay on every card for those who want to dig
              deeper.
            </p>
          </Step>
        </Section>

        <Section id="final-product" title="final product">
          <Flows flows={FLOWS} wideMedia />
        </Section>

        <Section id="impact" title="projected impact + what next?">
          <Columns
            className="text-black"
            left={
              <Paras className="text-muted">
                <p>
                  <Key>Faster first choices.</Key> Compact series cards and the Ask a Barista quiz should cut the time new
                  visitors spend scrolling through the catalog.
                </p>
                <p>
                  <Key>More confident purchases.</Key> Tasting notes and personal barista notes should help customers feel
                  sure about what they’re buying. <Em>Measure:</Em> confidence ratings in testing, and how often users add a
                  quiz recommendation to their cart.
                </p>
                <p>
                  <Key>Serving both audiences.</Key> Newcomers get guidance through the quiz, while regulars see what’s new
                  in This Month’s Roasts. Origin details stay on every card, so the redesign adds an easier way in without
                  losing the depth Moonwake is known for.
                </p>
              </Paras>
            }
            right={
              <Paras>
                <p>
                  At this moment, the quiz is built on placeholder logic, and the recommendations rotate rather than truly
                  match.
                </p>
                <p>
                  <Em>I’d test with real customers.</Em> Run sessions with both first-time visitors and Moonwake regulars to
                  see whether the redesign actually helps newcomers choose faster.
                </p>
                <p>
                  <Em>Bring it to the cafe.</Em> I hope to share this with the Moonwake team and explore how the quiz could
                  live in their Shopify store, or even on an in-store tablet, so the online and in-person barista experiences
                  work together.
                </p>
              </Paras>
            }
          />
        </Section>

        <Section id="reflection" title="reflections">
          <p className="text-case text-black">
            Moonwake holds a special place in my heart. As a barista, I’m still learning the craft, and this redesign is my
            way of bringing that learning online, meeting customers where I once was, confused but curious. I hope to keep
            building on it so the website can feel as welcoming as our counter.
          </p>
        </Section>
      </CaseStudyLayout>
    </PageTransition>
  )
}
