export const guideLabels = {
  en: { title: "Child growth guides", home: "Heightmaxxing AI home", more: "More growth guides", assessment: "Start a web assessment" },
  "zh-CN": { title: "儿童生长指南", home: "Heightmaxxing AI 首页", more: "更多生长指南", assessment: "开始网页评估" },
} as const;

type GuideCopy = {
  title: string;
  description: string;
  sections: [heading: string, body: string][];
};

type Guide = {
  slug: string;
  copy: Record<keyof typeof guideLabels, GuideCopy>;
  source?: { label: string; url: string };
};

export const growthGuides: Guide[] = [
  {
    slug: "how-height-predictions-work",
    copy: {
      en: {
        title: "How adult height predictions work",
        description: "See what the Heightmaxxing AI estimator uses and why a new measurement can change the result.",
        sections: [
          ["Start with a measurement and its date", "The assessment uses your child’s age, sex, height and weight. For a past measurement, use the age when it was taken. Entering a height from six months ago with today’s age makes the measurement look shorter for age than it was at the time."],
          ["How the estimates differ", "The machine-learning estimate uses the assessment inputs to project future height. With both parents’ heights, you can also request an AI estimate. The baby calculator uses a separate mid-parental calculation based on parents’ heights. Compare estimates in context: each method uses different information, and agreement between them gives no guarantee about adult height."],
          ["Why estimates change", "A new measurement changes what the model knows about your child. Differences in how the measurement was taken can also move the estimate. If an update surprises you, check the age and units, then remeasure under similar conditions. The model has limited information about individual growth and puberty timing, so discuss growth concerns with your child’s clinician."],
        ],
      },
      "zh-CN": {
        title: "成年身高如何预测",
        description: "了解预测需要哪些数据，以及为什么新的测量记录可能改变结果。",
        sections: [
          ["使用测量时的年龄", "评估需要孩子的年龄、性别、身高和体重。使用以往的记录时，请填写测量当天的年龄。将半年前的身高与现在的年龄配对，会使孩子在同龄人中显得比当时更矮。"],
          ["不同估算方式有何区别", "机器学习模型根据评估数据推算未来身高。提供父母双方的身高后，还可以获取 AI 估算。婴儿身高计算器则采用独立的父母身高法。不同方法依据的信息各有差异，即使结果相似，孩子最终的身高也仍有不确定性。"],
          ["为什么结果会变化", "新的测量数据会影响预测，测量方式的差异也会影响结果。如果新结果出乎意料，先核对年龄和单位，再在相似条件下重新测量。模型对个体生长及青春期时间掌握有限。如果担心孩子的生长，请与医生沟通。"],
        ],
      },
    },
  },
  {
    slug: "measure-height-at-home",
    source: { label: "CDC · Measuring Children’s Height and Weight", url: "https://www.cdc.gov/bmi/child-teen-calculator/measure-child-height-weight.html" },
    copy: {
      en: {
        title: "How to measure a child’s height at home",
        description: "Use a wall, a flat book and a tape measure to take a repeatable standing-height measurement.",
        sections: [
          ["Set up your measuring spot", "Pick a flat wall and hard floor. A baseboard can push the heels away from the wall, so use a clear section if available. Get a rigid book and a tape measure, then have your child remove shoes and anything that adds height above the crown."],
          ["Take a standing measurement", "Ask your child to stand with feet flat and together, legs straight, and eyes looking ahead. Lower the book until it touches the top of their head, keeping the book level and its edge against the wall. Mark the bottom edge at eye level and measure from the floor to the mark. If the child moved or the book tilted, reset the setup and repeat. For children under two, ask your clinician about measuring length while lying down."],
          ["Make the next measurement comparable", "Use the same spot, method and approximate time of day when possible. Record the date, height and units, plus the time of day and whether it was taken at home or at a clinic. For example, a morning home reading and an evening clinic reading are worth keeping with their original context. Check for differences in setup before interpreting a small change as growth."],
        ],
      },
      "zh-CN": {
        title: "如何在家测量孩子的身高",
        description: "用平整的墙面、硬皮书和卷尺，测量便于日后比较的站立身高。",
        sections: [
          ["准备测量位置", "找一面平直的墙和一块坚硬的地面。尽量避开会顶住脚跟的踢脚线。准备一本硬皮书和一把卷尺，让孩子脱鞋并取下会垫高头顶的饰物。"],
          ["测量站立身高", "让孩子双脚并拢、脚掌踩平、双腿伸直，眼睛平视前方。把书水平放到孩子头顶，书边贴墙，在视线与书底齐平时标记高度，再量地面到标记的距离。如果孩子动了或书歪了，可以重新测量。两岁以下儿童可请医生指导如何测量卧位身长。"],
          ["让下次的数据易于比较", "尽量使用相同的位置、方法和相近的时段。记下日期、身高、单位、时段及测量地点。例如，家里早上和诊所傍晚的数据都可以保留，并注明各自的测量条件。如果差值很小，先比较测量条件，再判断身高是否有变化。"],
        ],
      },
    },
  },
  {
    slug: "read-growth-charts-and-ranges",
    source: { label: "CDC · Growth Charts", url: "https://www.cdc.gov/growthcharts/index.htm" },
    copy: {
      en: {
        title: "How to read growth charts and prediction ranges",
        description: "Understand measured heights, percentiles, the typical range and the predicted range.",
        sections: [
          ["Find the observations first", "Age runs along the horizontal axis and height runs up the vertical axis. Measured points show height actually recorded at a given age. The projection shows the model’s estimate at future ages. When you review history, use the dates of measured points to see what changed over time."],
          ["Read percentiles as comparisons", "A height around the 25th percentile means roughly one quarter of the reference group for that age and sex is shorter. It describes a position in a reference distribution. A single percentile is one piece of information about a child’s growth. A clinician can interpret it alongside previous measurements and other information."],
          ["Tell the two shaded ranges apart", "The typical range summarizes heights in the reference population at each age. The predicted range represents the model’s uncertainty about your child’s future height given the inputs. Use the legend to identify each band. If the forecast shifts after a new measurement, check the measurement history and how the reading was taken before drawing conclusions."],
        ],
      },
      "zh-CN": {
        title: "如何看懂生长曲线和预测区间",
        description: "了解实际测量点、百分位、典型范围和预测区间各代表什么。",
        sections: [
          ["先看实际测量点", "横轴表示年龄，纵轴表示身高。测量点显示孩子在相应年龄记录的实际身高，预测曲线则显示模型对未来各年龄身高的估算。查看历史记录时，可以结合测量日期观察身高变化。"],
          ["用百分位进行比较", "身高在第 25 百分位附近，意味着同龄且同性别的参照人群中，约四分之一的人比这个身高矮。百分位反映孩子在参照人群中的位置。医生可以结合以往的测量和其他信息评估孩子的生长。"],
          ["区分两条阴影带", "典型范围反映各年龄参照人群的身高分布。预测区间反映模型根据输入数据估计孩子未来身高时的不确定性。可以通过图例识别两条阴影带。如果新测量值使预测发生变化，先核对历史记录和测量方式，再作判断。"],
        ],
      },
    },
  },
];
