// LYMEA 商品目录 v3 · 价格以欧分计，默认价为 null 表示询价
module.exports = /* LYMEA_JSON_BEGIN */
{
  "categories": [
    {
      "id": "hair",
      "name": "美发区",
      "pic": 1,
      "tagline": "染漂 · 洗护",
      "groups": [
        {
          "id": "dye",
          "name": "染漂"
        },
        {
          "id": "care",
          "name": "洗护"
        },
        {
          "id": "style",
          "name": "造型"
        },
        {
          "id": "tools",
          "name": "工具"
        },
        {
          "id": "disposable",
          "name": "一次性用品"
        }
      ]
    },
    {
      "id": "nails",
      "name": "美甲区",
      "pic": 9,
      "tagline": "甲油 · 卸甲",
      "groups": [
        {
          "id": "gel",
          "name": "甲油胶"
        },
        {
          "id": "finish",
          "name": "底胶与封层"
        },
        {
          "id": "remove",
          "name": "卸甲"
        },
        {
          "id": "tools",
          "name": "工具设备"
        },
        {
          "id": "disposable",
          "name": "一次性用品"
        }
      ]
    },
    {
      "id": "wax",
      "name": "脱毛区",
      "pic": 13,
      "tagline": "蜡品 · 护理",
      "groups": [
        {
          "id": "wax",
          "name": "脱毛蜡"
        },
        {
          "id": "care",
          "name": "脱毛护理"
        },
        {
          "id": "tools",
          "name": "工具设备"
        },
        {
          "id": "disposable",
          "name": "一次性用品"
        }
      ]
    },
    {
      "id": "beauty",
      "name": "美容区",
      "pic": 35,
      "tagline": "面部 · 身体",
      "groups": [
        {
          "id": "facial",
          "name": "面部护理"
        },
        {
          "id": "body",
          "name": "身体护理"
        },
        {
          "id": "tools",
          "name": "美容工具"
        },
        {
          "id": "disposable",
          "name": "一次性用品"
        }
      ]
    }
  ],
  "products": [
    {
      "id": "color",
      "name": "经典染发膏",
      "it": "Crema colorante",
      "size": "100 ml",
      "unit": "支",
      "price": 190,
      "pic": 1,
      "options": [
        {
          "name": "1.0 自然黑",
          "color": "#211D20"
        },
        {
          "name": "3.0 深棕",
          "color": "#392721"
        },
        {
          "name": "4.0 自然棕",
          "color": "#51372A"
        },
        {
          "name": "5.0 浅棕",
          "color": "#73503C"
        },
        {
          "name": "6.0 深金",
          "color": "#896345"
        },
        {
          "name": "7.0 自然金",
          "color": "#A87F56"
        },
        {
          "name": "8.0 浅金",
          "color": "#C9A677"
        },
        {
          "name": "9.0 极浅金",
          "color": "#E0C499"
        },
        {
          "name": "5.1 灰棕",
          "color": "#65544B"
        },
        {
          "name": "6.1 深灰金",
          "color": "#867264"
        },
        {
          "name": "7.3 蜂蜜金",
          "color": "#BF8846"
        },
        {
          "name": "6.4 铜棕",
          "color": "#A45432"
        }
      ],
      "desc": "白盒经典系列。不同色号可分别加购，色块仅供参考，请以实物色卡为准。",
      "paths": [
        "hair/dye"
      ],
      "featured": true
    },
    {
      "id": "color-free",
      "name": "无氨染发膏",
      "it": "Crema colorante senza ammoniaca",
      "size": "100 ml",
      "unit": "支",
      "price": null,
      "pic": 21,
      "options": [
        {
          "name": "1.0 自然黑",
          "color": "#211D20"
        },
        {
          "name": "3.0 深棕",
          "color": "#392721"
        },
        {
          "name": "4.0 自然棕",
          "color": "#51372A"
        },
        {
          "name": "5.0 浅棕",
          "color": "#73503C"
        },
        {
          "name": "6.0 深金",
          "color": "#896345"
        },
        {
          "name": "7.0 自然金",
          "color": "#A87F56"
        }
      ],
      "desc": "黑盒无氨系列。下单时请核对系列与色号，颜色以实物色卡为准。",
      "paths": [
        "hair/dye"
      ]
    },
    {
      "id": "powder",
      "name": "经典漂粉",
      "it": "Polvere decolorante classica",
      "size": "500 g",
      "unit": "罐",
      "price": null,
      "pic": 2,
      "options": [],
      "desc": "基础款漂粉，单罐选购。双氧奶在同一分类中单独选购。",
      "paths": [
        "hair/dye"
      ]
    },
    {
      "id": "powder-cool",
      "name": "冷调漂粉",
      "it": "Polvere decolorante biondo freddo",
      "size": "500 g",
      "unit": "罐",
      "price": null,
      "pic": 22,
      "options": [],
      "desc": "冷色调系列。与经典款、黑炭款分开计数。",
      "paths": [
        "hair/dye"
      ],
      "featured": true
    },
    {
      "id": "powder-black",
      "name": "黑炭漂粉",
      "it": "Polvere decolorante al carbone",
      "size": "500 g",
      "unit": "罐",
      "price": null,
      "pic": 23,
      "options": [],
      "desc": "黑炭系列漂粉，单罐选购。请按实际包装核对产品型号。",
      "paths": [
        "hair/dye"
      ]
    },
    {
      "id": "developer",
      "name": "双氧奶",
      "it": "Ossidante in crema",
      "size": "1 L",
      "unit": "瓶",
      "price": null,
      "pic": 3,
      "options": [
        {
          "name": "10 Vol · 3%",
          "color": ""
        },
        {
          "name": "20 Vol · 6%",
          "color": ""
        },
        {
          "name": "30 Vol · 9%",
          "color": ""
        },
        {
          "name": "40 Vol · 12%",
          "color": ""
        }
      ],
      "desc": "每瓶 1 升。不同浓度可分别加购，请核对瓶身的 Vol 标识。",
      "paths": [
        "hair/dye"
      ]
    },
    {
      "id": "shampoo",
      "name": "沙龙洗发水",
      "it": "Shampoo professionale",
      "size": "1 L",
      "unit": "瓶",
      "price": null,
      "pic": 4,
      "options": [
        {
          "name": "角蛋白",
          "color": ""
        },
        {
          "name": "染后护理",
          "color": ""
        },
        {
          "name": "日常清洁",
          "color": ""
        },
        {
          "name": "水润护理",
          "color": ""
        }
      ],
      "desc": "沙龙洗护区常用的升装系列。另有 10 L 大桶洗发水可选。",
      "paths": [
        "hair/care"
      ]
    },
    {
      "id": "mask",
      "name": "角蛋白发膜",
      "it": "Maschera alla cheratina",
      "size": "500 ml",
      "unit": "罐",
      "price": null,
      "pic": 5,
      "options": [],
      "desc": "角蛋白洗护系列发膜，可与同系列洗发水搭配选购。",
      "paths": [
        "hair/care"
      ]
    },
    {
      "id": "oil",
      "name": "护发精油",
      "it": "Olio per capelli",
      "size": "100 ml",
      "unit": "瓶",
      "price": null,
      "pic": 6,
      "options": [],
      "desc": "沙龙造型与日常发尾护理用油，按瓶选购。",
      "paths": [
        "hair/care"
      ],
      "featured": true
    },
    {
      "id": "spray",
      "name": "定型发胶",
      "it": "Lacca per capelli",
      "size": "500 ml",
      "unit": "瓶",
      "price": null,
      "pic": 7,
      "options": [
        {
          "name": "自然定型",
          "color": ""
        },
        {
          "name": "强力定型",
          "color": ""
        }
      ],
      "desc": "喷雾型发胶。请按需要的定型强度选择。",
      "paths": [
        "hair/style"
      ]
    },
    {
      "id": "mousse",
      "name": "造型摩丝",
      "it": "Schiuma modellante",
      "size": "300 ml",
      "unit": "瓶",
      "price": null,
      "pic": 24,
      "options": [],
      "desc": "泡沫型造型产品，按瓶选购。",
      "paths": [
        "hair/style"
      ]
    },
    {
      "id": "pomade",
      "name": "造型发蜡",
      "it": "Cera modellante",
      "size": "150 ml",
      "unit": "罐",
      "price": null,
      "pic": 8,
      "options": [
        {
          "name": "哑光",
          "color": ""
        },
        {
          "name": "亮泽",
          "color": ""
        }
      ],
      "desc": "短发造型系列，可选哑光或亮泽质感。",
      "paths": [
        "hair/style"
      ]
    },
    {
      "id": "styling-gel",
      "name": "定型啫喱",
      "it": "Gel modellante",
      "size": "500 ml",
      "unit": "罐",
      "price": null,
      "pic": 25,
      "options": [],
      "desc": "大罐装定型啫喱，适合沙龙造型区补货。",
      "paths": [
        "hair/style"
      ]
    },
    {
      "id": "gel",
      "name": "光疗甲油胶",
      "it": "Smalto semipermanente UV/LED",
      "size": "15 ml",
      "unit": "瓶",
      "price": null,
      "pic": 9,
      "options": [
        {
          "name": "001 奶白",
          "color": "#F6F0E7"
        },
        {
          "name": "002 裸杏",
          "color": "#EAC2A4"
        },
        {
          "name": "003 透粉",
          "color": "#F2C2C7"
        },
        {
          "name": "004 奶茶",
          "color": "#C89680"
        },
        {
          "name": "005 玫瑰豆沙",
          "color": "#B36C72"
        },
        {
          "name": "006 珊瑚橘",
          "color": "#EF7054"
        },
        {
          "name": "007 正红",
          "color": "#CA162C"
        },
        {
          "name": "008 樱桃红",
          "color": "#A50F32"
        },
        {
          "name": "009 酒红",
          "color": "#691D30"
        },
        {
          "name": "010 红棕",
          "color": "#81382B"
        },
        {
          "name": "011 可可棕",
          "color": "#634537"
        },
        {
          "name": "012 葡萄紫",
          "color": "#553354"
        },
        {
          "name": "013 香芋紫",
          "color": "#BAA1CF"
        },
        {
          "name": "014 雾霾蓝",
          "color": "#879CB6"
        },
        {
          "name": "015 藏蓝",
          "color": "#223454"
        },
        {
          "name": "016 鼠尾草绿",
          "color": "#9CA993"
        },
        {
          "name": "017 墨绿",
          "color": "#194942"
        },
        {
          "name": "018 纯黑",
          "color": "#19191B"
        }
      ],
      "desc": "按色号选购。屏幕显示会有色差，颜色与透度请以实物甲片为准。",
      "paths": [
        "nails/gel"
      ],
      "featured": true
    },
    {
      "id": "base",
      "name": "美甲底胶",
      "it": "Base coat UV/LED",
      "size": "15 ml",
      "unit": "瓶",
      "price": null,
      "pic": 10,
      "options": [],
      "desc": "透明底胶，甲油胶和封层可单独选购。",
      "paths": [
        "nails/finish"
      ]
    },
    {
      "id": "top",
      "name": "美甲封层",
      "it": "Top coat UV/LED",
      "size": "15 ml",
      "unit": "瓶",
      "price": null,
      "pic": 26,
      "options": [
        {
          "name": "亮面",
          "color": ""
        },
        {
          "name": "磨砂",
          "color": ""
        }
      ],
      "desc": "可选亮面或磨砂效果，不同款式分别计数。",
      "paths": [
        "nails/finish"
      ]
    },
    {
      "id": "file",
      "name": "双面美甲锉条",
      "it": "Lima per unghie",
      "size": "双面",
      "unit": "条",
      "price": null,
      "pic": 11,
      "options": [
        {
          "name": "100/180",
          "color": ""
        },
        {
          "name": "180/240",
          "color": ""
        }
      ],
      "desc": "按条选购。数字对应锉条两面的目数。",
      "paths": [
        "nails/tools"
      ]
    },
    {
      "id": "lamp",
      "name": "美甲光疗灯",
      "it": "Lampada per unghie UV/LED",
      "size": "UV/LED",
      "unit": "台",
      "price": null,
      "pic": 12,
      "options": [],
      "desc": "美甲工作台用灯。请向店员确认功率、插头与适配产品。",
      "paths": [
        "nails/tools"
      ]
    },
    {
      "id": "hot-wax",
      "name": "罐装脱毛蜡",
      "it": "Cera depilatoria in barattolo",
      "size": "400 ml",
      "unit": "罐",
      "price": null,
      "pic": 13,
      "options": [
        {
          "name": "蜂蜜",
          "color": ""
        },
        {
          "name": "玫瑰",
          "color": ""
        },
        {
          "name": "芦荟",
          "color": ""
        }
      ],
      "desc": "罐装热蜡系列。选购前请核对蜡机的内胆尺寸。",
      "paths": [
        "wax/wax"
      ],
      "featured": true
    },
    {
      "id": "strips",
      "name": "无纺布脱毛蜡纸",
      "it": "Strisce depilatorie in TNT",
      "size": "100 片",
      "unit": "包",
      "price": null,
      "pic": 14,
      "options": [],
      "desc": "预裁无纺布蜡纸，按包选购，不含脱毛蜡。",
      "paths": [
        "wax/disposable"
      ]
    },
    {
      "id": "brush",
      "name": "专业滚梳",
      "it": "Spazzola tonda",
      "size": "多种直径",
      "unit": "把",
      "price": null,
      "pic": 15,
      "options": [
        {
          "name": "25 mm",
          "color": ""
        },
        {
          "name": "32 mm",
          "color": ""
        },
        {
          "name": "43 mm",
          "color": ""
        },
        {
          "name": "53 mm",
          "color": ""
        }
      ],
      "desc": "按梳筒直径选择，多种尺寸可分别加购。",
      "paths": [
        "hair/tools"
      ]
    },
    {
      "id": "bowl",
      "name": "染碗染刷套装",
      "it": "Ciotola e pennello per tinta",
      "size": "2 件套",
      "unit": "套",
      "price": null,
      "pic": 16,
      "options": [],
      "desc": "每套含一个调色碗和一把染发刷。",
      "paths": [
        "hair/tools"
      ]
    },
    {
      "id": "towel",
      "name": "一次性毛巾卷",
      "it": "Rotolo di asciugamani monouso",
      "size": "卷装",
      "unit": "卷",
      "price": null,
      "pic": 17,
      "options": [],
      "desc": "沙龙日常消耗品，按卷计数。",
      "paths": [
        "hair/disposable",
        "nails/disposable",
        "wax/disposable",
        "beauty/disposable"
      ]
    },
    {
      "id": "gloves",
      "name": "黑色一次性手套",
      "it": "Guanti neri monouso",
      "size": "100 只",
      "unit": "盒",
      "price": null,
      "pic": 18,
      "options": [
        {
          "name": "S",
          "color": ""
        },
        {
          "name": "M",
          "color": ""
        },
        {
          "name": "L",
          "color": ""
        },
        {
          "name": "XL",
          "color": ""
        }
      ],
      "desc": "按盒选购，每盒一个尺码。",
      "paths": [
        "hair/disposable",
        "nails/disposable",
        "wax/disposable",
        "beauty/disposable"
      ]
    },
    {
      "id": "cream",
      "name": "脱毛后护理霜",
      "it": "Crema post epilazione",
      "size": "500 ml",
      "unit": "瓶",
      "price": null,
      "pic": 19,
      "options": [],
      "desc": "美容院脱毛后护理系列，按瓶选购。",
      "paths": [
        "wax/care",
        "beauty/body"
      ]
    },
    {
      "id": "refill",
      "name": "大桶洗发水",
      "it": "Shampoo in tanica",
      "size": "10 L",
      "unit": "桶",
      "price": 1600,
      "pic": 20,
      "options": [],
      "desc": "沙龙洗护区补充装，每桶 10 升。需要小包装可选「沙龙洗发水」。",
      "paths": [
        "hair/care"
      ]
    },
    {
      "id": "neck",
      "name": "一次性围脖纸",
      "it": "Carta collo monouso",
      "size": "5 卷",
      "unit": "包",
      "price": null,
      "pic": 27,
      "desc": "理发用弹力围脖纸，按包选购。",
      "options": [],
      "paths": [
        "hair/disposable"
      ]
    },
    {
      "id": "cape",
      "name": "一次性染发围布",
      "it": "Mantelline monouso",
      "size": "50 件",
      "unit": "包",
      "price": null,
      "pic": 28,
      "desc": "透明披肩式围布，用于染发服务。",
      "options": [],
      "paths": [
        "hair/disposable"
      ]
    },
    {
      "id": "nail-wipes",
      "name": "美甲无纺布棉片",
      "it": "Salviette per unghie senza pelucchi",
      "size": "200 片",
      "unit": "包",
      "price": null,
      "pic": 29,
      "desc": "方形美甲清洁棉片，按包选购。",
      "options": [],
      "paths": [
        "nails/disposable"
      ]
    },
    {
      "id": "remover",
      "name": "卸甲液",
      "it": "Solvente per smalto",
      "size": "500 ml",
      "unit": "瓶",
      "price": null,
      "pic": 30,
      "desc": "美甲卸除用品，按瓶选购。",
      "options": [],
      "paths": [
        "nails/remove"
      ]
    },
    {
      "id": "warmer",
      "name": "恒温热蜡机",
      "it": "Scaldacera elettrico",
      "size": "400 ml",
      "unit": "台",
      "price": null,
      "pic": 31,
      "desc": "罐装蜡加热设备，选购前请核对蜡罐直径和规格。",
      "options": [],
      "paths": [
        "wax/tools"
      ]
    },
    {
      "id": "spatula",
      "name": "一次性脱毛木棒",
      "it": "Spatole monouso in legno",
      "size": "100 支",
      "unit": "包",
      "price": null,
      "pic": 32,
      "desc": "木质涂蜡棒，按包选购。",
      "options": [],
      "paths": [
        "wax/tools",
        "wax/disposable"
      ]
    },
    {
      "id": "pre-wax",
      "name": "脱毛前清洁露",
      "it": "Lozione pre epilazione",
      "size": "500 ml",
      "unit": "瓶",
      "price": null,
      "pic": 33,
      "desc": "脱毛前护理系列，按瓶选购。",
      "options": [],
      "paths": [
        "wax/care"
      ]
    },
    {
      "id": "beads",
      "name": "颗粒脱毛蜡",
      "it": "Cera depilatoria in perle",
      "size": "1 kg",
      "unit": "袋",
      "price": null,
      "pic": 34,
      "desc": "颗粒装热蜡，按袋选购。",
      "options": [],
      "paths": [
        "wax/wax"
      ]
    },
    {
      "id": "face-cream",
      "name": "面部保湿霜",
      "it": "Crema idratante per il viso",
      "size": "100 ml",
      "unit": "罐",
      "price": null,
      "pic": 35,
      "desc": "美容院面部护理系列，按罐选购。",
      "options": [],
      "paths": [
        "beauty/facial"
      ],
      "featured": true
    },
    {
      "id": "cleanser",
      "name": "洁面乳",
      "it": "Latte detergente viso",
      "size": "150 ml",
      "unit": "支",
      "price": null,
      "pic": 36,
      "desc": "面部清洁系列，按支选购。",
      "options": [],
      "paths": [
        "beauty/facial"
      ]
    },
    {
      "id": "face-kit",
      "name": "调膜碗与面膜刷",
      "it": "Ciotola e pennello per maschera",
      "size": "2 件套",
      "unit": "套",
      "price": null,
      "pic": 37,
      "desc": "每套含调膜碗及面膜刷各一个。",
      "options": [],
      "paths": [
        "beauty/tools"
      ]
    },
    {
      "id": "headband",
      "name": "一次性美容发带",
      "it": "Fasce per capelli monouso",
      "size": "50 条",
      "unit": "包",
      "price": null,
      "pic": 38,
      "desc": "面部护理用发带，按包选购。",
      "options": [],
      "paths": [
        "beauty/disposable"
      ]
    }
  ]
}
/* LYMEA_JSON_END */;
