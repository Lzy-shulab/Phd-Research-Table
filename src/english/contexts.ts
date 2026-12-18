// Each row extends a particular sense, in the dictionary's published order.
// The first three phrases rotate between exam passes. Distractors are plausible
// in the same situation without translating a different sense of the word.
type Variant = [phrase1: string, phrase2: string, phrase3: string, ...otherChoices: string[]]
const contexts: Record<string, Variant[]> = {
  address: [
    [
      'address a major problem',
      'address the needs of readers',
      'address a gap in the research',
      '预测，估计',
      '忽略，搁置',
      '引起，造成',
      '发现，察觉',
      '描述，列举'
    ],
    [
      'a permanent address',
      'confirm the delivery address',
      'a change of address',
      '邮编',
      '姓名',
      '收件人',
      '收货时间',
      '电话号码'
    ],
    [
      'a keynote address',
      'deliver an inaugural address',
      'the president’s opening address',
      '会议议程',
      '邀请函',
      '获奖名单',
      '新闻声明',
      '会议记录'
    ]
  ],
  novel: [
    [
      'a novel technique',
      'a novel way to learn',
      'a novel solution to the problem',
      '常规的，传统的',
      '实用的，可行的',
      '准确的，可靠的',
      '复杂的，精细的',
      '临时的，暂用的'
    ],
    [
      'publish a first novel',
      'a science fiction novel',
      'the final chapter of the novel',
      '人物传记',
      '散文集',
      '剧本',
      '学术专著',
      '诗集'
    ]
  ],
  yield: [
    [
      'yield valuable insights',
      'yield a reliable estimate',
      'the investment yields a profit',
      '预测，估计',
      '记录，整理',
      '检验，核对',
      '展示，汇报',
      '追踪，观察'
    ],
    [
      'the annual wheat yield',
      'increase the yield per hectare',
      'the yield on a bond',
      '需求，销量',
      '成本，开支',
      '资金，投入',
      '规模，范围',
      '损失，亏损'
    ],
    [
      'yield to public opinion',
      'yield to oncoming traffic',
      'refuse to yield in a debate',
      '反对，抵制',
      '坚持，维持',
      '预测，预期',
      '促进，推动',
      '忽视，回避'
    ]
  ],
  discipline: [
    [
      'a scientific discipline',
      'work across disciplines',
      'economics as a discipline',
      '课程表',
      '研究机构',
      '学历',
      '学位',
      '研究课题'
    ],
    [
      'maintain discipline in class',
      'a routine that requires discipline',
      'strict team discipline',
      '习惯，惯例',
      '动力，热情',
      '耐力，体能',
      '计划，安排',
      '技能，经验'
    ],
    [
      'discipline a student',
      'discipline an employee for misconduct',
      'the coach disciplined the team',
      '表扬，奖励',
      '雇用，招收',
      '指导，示范',
      '说服，鼓励',
      '评估，考核'
    ]
  ],
  conduct: [
    [
      'conduct a survey',
      'conduct an interview',
      'conduct a detailed analysis',
      '计划，筹备',
      '推迟，延后',
      '批准，许可',
      '复核，评价',
      '总结，汇报'
    ],
    [
      'metals conduct heat',
      'copper conducts electricity',
      'materials that conduct sound',
      '吸收，吸取',
      '储存，保留',
      '测量，记录',
      '产生，释放',
      '隔绝，阻挡'
    ],
    [
      'professional conduct',
      'standards of ethical conduct',
      'rules of good conduct',
      '信念，价值观',
      '规定，条款',
      '资格，身份',
      '礼节，仪式',
      '评价，声誉'
    ]
  ],
  issue: [
    [
      'discuss a sensitive issue',
      'a serious environmental issue',
      'resolve an outstanding issue',
      '结论，判断',
      '方案，对策',
      '现象，迹象',
      '过程，步骤',
      '证据，依据'
    ],
    [
      'issue an official warning',
      'issue a permit',
      'issue new guidelines',
      '修改，调整',
      '推迟，延后',
      '撤销，收回',
      '遵循，执行',
      '审查，核对'
    ],
    [
      'a special issue of the journal',
      'the March issue',
      'an article in the next issue',
      '章节，段落',
      '系列，丛书',
      '版本，版次',
      '栏目，专题',
      '页码，页数'
    ]
  ],
  critical: [
    [
      'a critical step in the process',
      'play a critical role',
      'critical to long-term success',
      '可选的，非必要的',
      '初步的，试探性的',
      '常规的，惯常的',
      '普遍的，常见的',
      '次要的，辅助的'
    ],
    [
      'a critical reading of the text',
      'critical analysis of the evidence',
      'develop critical reasoning skills',
      '客观中立的',
      '创造性的',
      '直觉性的',
      '描述性的',
      '循规蹈矩的'
    ],
    [
      'the patient remains critical',
      'a critical shortage of water',
      'a critical situation in the hospital',
      '持续的',
      '常见的',
      '暂时的',
      '可控的',
      '稳定的'
    ]
  ],
  approach: [
    [
      'a different approach to teaching',
      'a data-driven approach',
      'adopt a new approach',
      '目标，目的',
      '趋势，方向',
      '假设，前提',
      '结论，结果',
      '限制，条件'
    ],
    [
      'approach the coast',
      'as the deadline approaches',
      'the train is approaching the station',
      '离开，远离',
      '越过，超过',
      '标记，指出',
      '绕开，避开',
      '经过，穿过'
    ],
    [
      'approach a potential sponsor',
      'approach the editor for advice',
      'approach a colleague about funding',
      '拒绝，婉拒',
      '推荐，提名',
      '任命，雇用',
      '回应，答复',
      '介绍，展示'
    ]
  ],
  scale: [
    [
      'production on a small scale',
      'the scale of the problem',
      'the scale of the project',
      '速度',
      '成本',
      '结构',
      '趋势',
      '期限'
    ],
    [
      'read the scale on a thermometer',
      'a scale of one to a thousand',
      'draw the plan to scale',
      '温度，热量',
      '面积，体积',
      '间距，距离',
      '角度，方向',
      '误差，偏差'
    ],
    [
      'scale a mountain',
      'scale the wall',
      'scale a steep slope',
      '测绘',
      '绕过',
      '加固',
      '勘察',
      '修建'
    ],
    [
      'the scales of a fish',
      'the shiny scales on its skin',
      'a snake sheds its scales',
      '鱼鳍',
      '皮毛',
      '斑纹',
      '触角',
      '骨骼'
    ]
  ],
  abstract: [
    [
      'write a short abstract',
      'the abstract of a paper',
      'submit a conference abstract',
      '研究背景',
      '参考文献',
      '关键词',
      '附录',
      '研究提案'
    ],
    [
      'an abstract idea',
      'abstract reasoning',
      'an abstract representation',
      '具体的',
      '客观的',
      '实用的',
      '复杂的',
      '精确的'
    ],
    [
      'abstract key details',
      'abstract a general rule from examples',
      'abstract information from a report',
      '验证，核实',
      '记录，存档',
      '补充，扩展',
      '批评，质疑',
      '展示，呈现'
    ]
  ]
}
export const practiceVariant = (head: string, index: number) => contexts[head]?.[index]
export function contextFor(head: string, index: number, round: number, fallback?: string) {
  const variant = practiceVariant(head, index)
  return variant && round > 0 ? variant[(round - 1) % 3] : fallback
}
