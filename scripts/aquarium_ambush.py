"""Ambush fish. All coordinates are relative to total length, including the bill."""
import numpy as np

RED='redfin-pickerel'
JACK='jack-dempsey'
BASS='peacock-bass'
CHAIN='chain-pickerel'
FL='florida-gar'
LONG='longnose-gar'
GARS=(FL,LONG)
PIKES=(RED,CHAIN)

AMBUSH={
    RED:(.27,[(0,.008,-.019,.016),(.061,.013,-.026,.029),(.122,.046,-.041,.041),
        (.225,.063,-.063,.054),(.402,.079,-.077,.059),(.61,.067,-.069,.048),
        (.741,.045,-.044,.028),(.85,.029,-.029,.015)],
        (.128,.019,.016,.021,.009),[.99,.77,.27],(.112,.056),
        [(.589,.732,.078,.074,14),(.628,.737,-.072,.071,12)]),
    JACK:(.21,[(0,.018,-.024,.023),(.085,.094,-.108,.068),(.224,.185,-.157,.097),
        (.38,.201,-.173,.105),(.555,.167,-.138,.078),(.719,.079,-.076,.041),(.85,.069,-.062,.027)],
        (.145,.043,.025,.032,.015),[.86,.44,.23],(.137,-.018),
        [(.238,.559,.079,.053,17),(.55,.737,.109,.125,12),(.487,.718,-.095,.121,11)]),
    BASS:(.46,[(0,.015,-.023,.021),(.09,.076,-.082,.059),(.223,.136,-.126,.085),
        (.371,.16,-.135,.092),(.55,.139,-.121,.072),(.732,.065,-.065,.036),(.85,.055,-.048,.023)],
        (.138,.033,.019,.024,.011),[1,.298,.081],(.126,.009),
        [(.263,.525,.085,.056,14),(.541,.745,.088,.086,15),(.583,.743,-.082,.088,10)]),
    CHAIN:(.54,[(0,.006,-.018,.015),(.074,.011,-.023,.027),(.15,.044,-.043,.039),
        (.231,.061,-.059,.047),(.411,.07,-.07,.052),(.6,.061,-.064,.042),
        (.736,.039,-.039,.025),(.85,.026,-.024,.014)],
        (.149,.017,.013,.017,.008),[.96,.82,.39],(.104,.058),
        [(.612,.739,.076,.077,15),(.646,.752,-.067,.069,13)]),
    FL:(.72,[(0,.006,-.01,.01),(.086,.01,-.014,.019),(.148,.035,-.028,.036),
        (.237,.052,-.052,.051),(.357,.069,-.066,.058),(.55,.062,-.064,.049),
        (.726,.044,-.046,.034),(.85,.03,-.027,.016)],
        (.149,.014,.012,.016,.007),[.83,.68,.31],(.091,-.027),
        [(.664,.773,.063,.063,9),(.689,.774,-.056,.063,9)]),
    LONG:(.91,[(0,.005,-.006,.005),(.098,.004,-.006,.006),(.176,.008,-.01,.011),
        (.22,.028,-.023,.027),(.3,.041,-.04,.038),(.433,.054,-.052,.046),
        (.611,.049,-.051,.04),(.754,.035,-.034,.027),(.85,.024,-.022,.015)],
        (.222,.011,.009,.012,.0053),[.95,.78,.4],(.081,-.024),
        [(.685,.78,.057,.061,9),(.704,.78,-.052,.059,9)])
}

COLORS={
    RED:('393921','b6a454','f6eac7','9c2212','ff782a'),
    JACK:('141c22','52423a','94704b','131a21','86644b'),
    BASS:('515427','e9b533','ffe4a7','942813','ff8629'),
    CHAIN:('303b22','d5c66a','faf3d5','59542e','cea653'),
    FL:('453b28','b59a62','fff1c9','605036','ccab65'),
    LONG:('263228','9c985c','f4edd6','594b2d','dfb95f')
}

def roots(name):
    return (.334 if name==LONG else .269, .527 if name in GARS+PIKES else .308)


def skin(name,u,s,grain,noise,relief,rough,mix,smooth,palette):
    back,flank,belly,_,_=palette
    color=mix(back,flank,smooth(.08,.52,s))
    color=mix(color,belly,smooth(.52,.806,s))
    side=1-smooth(.57,.778,s)
    x=u+.003*noise
    if name in GARS:
        # Ganoid scales are closely interlocking lozenges, without free round edges.
        start=.325 if name==LONG else .243
        mask=smooth(start-.014,start+.023,u)
        a,b=x*46-.09*noise,s*9+.28*np.sin(7*u)
        distance=np.minimum(abs((a+b)%1-.5),abs((a-b)%1-.5))
        groove=(1-smooth(.003,.101,distance))*mask
        relief=.09*grain+.14*noise-.64*groove+.21*mask*np.sin((a+b)*6.283)
        rough=.38+.26*groove+.052*grain
        color+=(-.131*groove+.048*mask*np.sin((a-b)*6.283))[...,None]
        spots=np.zeros_like(s)
        rng=np.random.default_rng(552 if name==LONG else 86)
        for i in range(40 if name==FL else 22):
            cx=rng.uniform(.117 if name==FL else .485,.832)
            cy=rng.uniform(.07,.596)
            r=rng.uniform(.005,.014)
            spots=np.maximum(spots,1-smooth(.69,1.1,np.hypot((x-cx)/r,(s-cy)*.186/r)))
        color=mix(color,[.074,.064,.042],spots*.94)
        # Pigmented edge on each half of the long, independently rigged bill.
        lip=np.exp(-((s-.51)/.072)**2)*(1-smooth(start-.16,start-.101,u))
        color=mix(color,[.195,.145,.072],lip*.83)
    elif name in PIKES:
        gate=smooth(.177,.244,u)*side
        if name==RED:
            bars=np.cos(x*146+1.42*np.sin(10*s+17*u)+s*4)
            ink=smooth(-.33,.67,bars+.4*noise)
        else:
            # Distorted, joined cells rather than repeated straight stripes.
            a=81*x+1.38*np.sin(18*s+12*u)
            b=22*s+.88*np.sin(58*u+5*s)+noise*.33
            ink=1-smooth(.16,.51,np.abs(np.cos(a)+np.sin(b)*.79))
        eye=AMBUSH[name][2][0]
        tear=1-smooth(.004,.014,abs(x-eye-(s-.35)*(.146 if name==RED else .026)))
        color=mix(color,[.088,.107,.049],np.maximum(.82*gate*ink,tear*smooth(.29,.42,s)*side))
    elif name==JACK:
        color*=1-(.46*side*smooth(.195,.31,x)*(.5+.5*np.cos(72*x+3*s))**2)[...,None]
        pearl=np.sin(165*x+1.7*np.sin(48*s))**2*np.cos(51*s+noise)**2
        fleck=smooth(.48,.82,pearl+noise*.19)*smooth(.015,.132,u)
        color=mix(color,mix([.084,.484,.84],[.39,1,.852],.52+.43*np.sin(31*x+s*9)),fleck)
        rough=rough*(1-.52*fleck)
        relief+=.25*fleck
    else:
        bars=np.minimum.reduce([abs(x-k+.033*(s-.34)) for k in (.328,.504,.675)])
        color=mix(color,[.082,.09,.045],(1-smooth(.014,.046,bars))*(1-smooth(.397,.645,s)))
        spot=np.hypot((x-.796)/.032,(s-.43)/.177)
        color=mix(color,[1,.87,.33],1-smooth(1.15,1.38,spot))
        color=mix(color,[.055,.049,.035],1-smooth(.78,.96,spot))
        color=mix(color,[.98,.35,.074],smooth(.58,.82,s)*(1-smooth(.17,.32,x))*.86)
    color+=(.26*relief+.059*noise+.024*grain)[...,None]
    return color,relief,rough


def web(name,kind,u,v,ray,noise,weave,mix,smooth,palette):
    _,_,_,dark,light=palette
    tone=mix(dark,light,.27+.49*ray+.14*v+.075*noise+weave)
    speck=np.sin(22*u+v+noise*.45)**2*np.cos(12*v+u*4)**2
    if name in GARS or name==CHAIN:
        tone=mix(tone,[.102,.074,.041],smooth(.46,.79,speck))
    if name==JACK:
        dots=np.cos(45*u+noise)**2*np.sin(24*v+4*u)**2
        tone=mix(tone,[.21,.861,.87],smooth(.52,.84,dots))
        tone=mix(tone,[.86,.334,.204],smooth(.92,.99,v))
    if name==BASS and kind=='sail':
        tone=mix([.227,.199,.118],[.918,.748,.26],.24+.52*ray+.21*v)
    return tone
