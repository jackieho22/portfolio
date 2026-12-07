import { motion, useReducedMotion } from 'motion/react'
import CaseStudyLayout, { ACCENTS, Section } from '../../components/case-study/CaseStudyLayout.jsx'
import { CaseStudyHeader, Columns, Em, FlowVideo, Flows, Key, Paras, Stats, Step, StickyNote } from '../../components/case-study/parts.jsx'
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

const CHIPS = ['figma', 'concept design', 'claude']

const STATS = [
  { label: 'timeline', value: '4 weeks' },
  { label: 'role', value: 'product designer' },
  { label: 'tools', value: 'figma, claude code' },
]

const NOTES = [
  { title: 'what’s my target?', tilt: -2, body: 'goals and stats become a personalized macro plan in about two minutes.' },
  { title: 'where can i eat?', tilt: 1.5, body: 'nearby restaurants, each pin showing how many meals fit the user’s plan.' },
  { title: 'what should i order?', tilt: -1, body: 'meals ranked by fit, with protein up front and smart modifications.' },
]

const v = (name) => ({
  video: { webm: `/fitcheck/${name}-cropped.webm`, mp4: `/fitcheck/${name}-cropped.mp4` },
  poster: `/fitcheck/${name}-poster.jpg`,
})

const FLOWS = [
  {
    title: 'Onboarding',
    ...v('onboarding'),
    label: 'Screen recording of the FitCheck onboarding flow: picking a goal, entering stats with sliders, and getting daily calorie and macro targets.',
    body: [
      'A quick, guided setup that turns a few inputs into a personalized plan. Users pick a goal, enter their stats with friendly sliders and unit toggles, and set dietary preferences.',
      'The flow ends with their recommended daily calorie and macro targets.',
    ],
  },
  {
    title: 'Home Page',
    ...v('home'),
    label: 'Screen recording of the FitCheck home page: quick-mode chips re-ranking meals, photo-led meal cards and curated collections.',
    body: [
      'The home page answers “what should I get?” instead of “where should I go?” Quick-mode chips like “Post-workout” re-rank meals instantly for the moment, and photo-led cards and curated collections make browsing feel appetizing rather than clinical.',
    ],
  },
  {
    title: 'Navigation (Map)',
    ...v('map'),
    label: 'Screen recording of the FitCheck map: restaurant pins showing how many meals fit, then a restaurant’s meals with fit labels and Verified or Estimated badges.',
    body: [
      'Every pin shows how many meals fit the user’s plan, so they can compare restaurants at a glance before tapping in.',
      'Fit labels and “Verified” or “Estimated” badges show users how much to trust each meal.',
    ],
  },
  {
    title: 'Profile',
    ...v('profile'),
    label: 'Screen recording of the FitCheck profile: per-meal targets, fit priorities, dietary filters and ordering modifications.',
    body: [
      'Profile is a control panel, not a tracker: every setting changes which meals FitCheck recommends. Per-meal targets, fit priorities, dietary filters, and ordering modifications tune results to how people actually eat out.',
    ],
  },
]


const CARD_TILT = 4
const CARD_SPRING = { type: 'spring', stiffness: 110, damping: 15, mass: 1.2 } // same soft feel as the sticky notes

function RedditComment() {
  const reduced = useReducedMotion()
  return (
    <figure className="mt-12 sm:mt-16">
      <motion.div
        className="mx-auto w-[94%] rounded-xl bg-white px-3 pb-6 pt-2.5 shadow-soft sm:w-full sm:px-2 sm:pb-7"
        initial={false}
        animate={{ rotate: CARD_TILT }}
        whileHover={reduced ? undefined : { rotate: CARD_TILT - 2.5 }}
        transition={CARD_SPRING}
      >
        <div className="flex items-center gap-[0.6875rem] font-reddit">
          {/* Generic avatar, drawn locally. */}
          <span
            aria-hidden="true"
            className="grid size-[2.125rem] shrink-0 place-items-center rounded-full bg-[radial-gradient(circle_at_30%_25%,#F7C59F,#E8794A_55%,#C1502E)] text-sm font-normal text-white"
          >
            u
          </span>
          <figcaption className="text-xs text-black">user123 from Reddit</figcaption>
        </div>
        <blockquote className="mt-1.5 pl-[2.8125rem] pr-2 font-reddit text-sm font-light leading-snug text-black sm:pr-10">
          “What’s worked for me is focusing on portion control and making choices that are easier to estimate… Eating out
          is part of life, and it’s not worth spiraling over numbers you can’t control.”
        </blockquote>
      </motion.div>
      <div className="mt-1 flex items-end gap-2 pl-[3%] sm:pl-1">
        <img src="/fitcheck/note-arrow.svg" alt="" className="mb-1 h-[0.7rem] w-[2.2rem] rotate-[57.76deg]" />
        <p className="-rotate-2 font-mono text-xs text-muted">What if I made this a reality.</p>
      </div>
    </figure>
  )
}

export default function FitCheckCaseStudy({ project }) {
  return (
    <PageTransition className="font-display">
      <CaseStudyLayout
        toc={TOC}
        back={{ pathname: '/', state: { toCard: project.slug } }}
        accent={ACCENTS.fitcheck}
        next={getProject('moonwake')}
      >
        <CaseStudyHeader project={project} chips={CHIPS} />

        <Section id="basically" title="so basically...">
          <p className="text-lead text-black">
            Health-conscious people struggle to eat out while sticking to their goals because restaurants and food apps
            focus on calories, leaving macros as an afterthought. FitCheck combines restaurant discovery with nutrition
            tracking: users set their goals, get a personalized macro plan, and see nearby meals ranked by what is “fit”
            for them.
          </p>
          <Stats items={STATS} background="var(--color-fern-pale)" />
        </Section>

        <Section id="context" title="context">
          <Columns
            left={
              <p className="text-muted">
                Eating out isn’t <Key>occasional</Key>, it’s a regular part of people’s week.
              </p>
            }
            right={
              <p className="text-muted">
                FitCheck came to be when I realized my friends on my dragon boat team hated cooking, hated being on a cut,
                but loved eating out. We didn’t want to give up our favorite restaurants, just stay within our limits while
                we enjoyed them.
              </p>
            }
          />
        </Section>

        <Section id="problem" title="problem">
          <Columns
            left={
              <p className="text-muted">
                <Key>Existing solutions</Key> are able to track macronutrients but <Key>overwhelm</Key> the user that uses
                them.
              </p>
            }
            right={
              <p className="text-muted">
                Calories tell only half the story. Restaurants are only required to post calories, and existing apps fall
                short: users find MyFitnessPal limited without paying, LoseIt! inaccurate, Cronometer overwhelming, and Yelp
                missing nutrition info entirely. People with fitness goals are left guessing every time they eat out.
              </p>
            }
          />
          <RedditComment />
        </Section>

        <Section id="goals" title="goals">
          <Columns
            left={
              <Paras className="text-muted">
                <p>
                  <Key>To build</Key> confidence when eating out.
                </p>
                <p>
                  <Key>To understand</Key> what’s in their food.
                </p>
                <p>
                  <Key>To make</Key> goal friendly choices faster.
                </p>
              </Paras>
            }
            right={
              <p className="text-black">
                To design an app that helps users achieve their fitness goals without being deterred by the fears of eating
                out.
              </p>
            }
          />
        </Section>

        <Section id="process" title="process + dialing in">
          <Step n="01" title="The Nutrition Problem">
            <Paras>
              <p>
                My initial instinct was to build a complete nutrition tracker alongside a mapping and navigation platform. I
                realized quickly this was not going to work. More data isn’t always better. Users described apps as
                “overwhelming”, with its micronutrient focus leaving them stressed about vitamins.
              </p>
              <p>
                I narrowed the scope. I plan to give users numbers that actually drive fitness goals and the ones
                restaurants almost never show.
              </p>
            </Paras>
          </Step>

          <Step
            n="02"
            title="Choosing the Primary User"
            after={
              <div className="mt-8 aspect-[653/332] overflow-hidden rounded-xl shadow-soft">
                <img
                  src="/fitcheck/case-image1.jpg"
                  alt="My dragon boat team smiling together outdoors in matching UCLA Dragon Boat jerseys."
                  loading="lazy"
                  className="size-full object-cover object-bottom"
                />
              </div>
            }
          >
            <p>
              I went back and forth on who the app was really for. Restaurants? Training groups? Bodybuilders? In the end,
              I returned to where FitCheck started: people who just want to enjoy a meal without spending time guessing what
              fits their goals.
            </p>
          </Step>

          <Step
            n="03"
            title="Deciding What to Lead With"
            after={
              <ul className="mt-8 flex flex-wrap justify-center gap-x-4 gap-y-6 sm:justify-between sm:pl-10 sm:pr-1">
                {NOTES.map((note) => (
                  <StickyNote key={note.title} title={note.title} tilt={note.tilt}>
                    {note.body}
                  </StickyNote>
                ))}
              </ul>
            }
          />

          <Step n="04" title="Designing for Trust">
            <div className="grid gap-x-5 gap-y-5 sm:grid-cols-[auto_minmax(0,1fr)]">
              <div className="relative aspect-[186/394] w-[clamp(9.5rem,13vw,15rem)] overflow-hidden rounded-[1.625rem]">
                <img
                  src="/fitcheck/case-image2.png"
                  alt="The first AI-generated pass of the FitCheck map screen: a dark street map with pins labelled with how many meals fit, like “4 fits” and “3 fits”."
                  loading="lazy"
                  className="absolute left-[-2.15%] top-[-0.78%] h-[101.55%] w-[103.76%] max-w-none"
                />
              </div>
              <div className="flex flex-col justify-between gap-5">
                <p>
                  Most independent restaurants don’t publish nutrition info, so some numbers have to be estimates. Rather
                  than hiding that, I made it visible: verified and estimated data get distinct badges.
                </p>
                <p className="text-muted">
                  <span aria-hidden="true" className="sm:hidden">
                    ↑{' '}
                  </span>
                  <span aria-hidden="true" className="hidden sm:inline">
                    ←{' '}
                  </span>
                  This is the first AI pass of the navigation screen. From here, I continued to redesign and adjusted for
                  easy readability.
                </p>
              </div>
            </div>
          </Step>
        </Section>

        <Section id="final-product" title="final product">
          <Flows
            flows={FLOWS.map((flow) => ({
              ...flow,
              media: <FlowVideo video={flow.video} poster={flow.poster} label={flow.label} />,
            }))}
          />
        </Section>

        <Section id="impact" title="projected impact + what next?">
          <Columns
            className="text-black"
            left={
              <Paras className="text-muted">
                <p>
                  <Key>Faster decisions when eating out.</Key> Showing fit counts on pins and ranking meals by user’s plan
                  should cut time spent scanning menus. <Em>Measure:</Em> time from opening the app to choosing a meal.
                </p>
                <p>
                  <Key>More confident choices.</Key> Fit labels and Verified/Estimated badges should help users trust what
                  they order. <Em>Measure:</Em> trust ratings in testing, and how often users save or select a recommended
                  meal.
                </p>
                <p>
                  <Key>Filling in the gaps.</Key> Restaurant apps ignore macros, and tracking apps don’t help choose a place.
                  FitCheck connects the two at the moment of decision.
                </p>
              </Paras>
            }
            right={
              <Paras>
                <p>
                  Right now, FitCheck is built on estimations. I would want to validate macro accuracy. Partner with
                  restaurants, or use published nutrition data, to grow the share of “Verified” meals, since trust in
                  numbers is the basis of FitCheck.
                </p>
                <p>
                  <Em>Build group mode.</Em> A way for friends with different goals to find a restaurant where everyone has
                  a fit, addressing a social pain point of eating out.
                </p>
              </Paras>
            }
          />
          <img
            src="/fitcheck/case-image3.jpg"
            alt="Friends laughing and sharing tacos and drinks around a restaurant table."
            loading="lazy"
            className="mx-auto mt-[clamp(3rem,6vw,4.5rem)] aspect-[3/2] w-full rounded-xl object-cover shadow-soft sm:w-[73.7%]"
          />
        </Section>

        <Section id="reflection" title="reflections">
          <Paras className="text-case text-black">
            <p>
              As my first end-to-end project, FitCheck taught me to treat early designs as hypotheses. Feedback changed my
              palette, imagery, and navigation in ways I would not have predicted.
            </p>
            <p>
              Defining what the app isn’t (a tracker) kept it focused and building a working prototype exposed details I’d
              never catch in static frames. Next time, I’d test earlier, at the lofi stage, to catch issues before they’re
              built.
            </p>
          </Paras>
        </Section>

      </CaseStudyLayout>
    </PageTransition>
  )
}
