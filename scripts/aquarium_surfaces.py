"""Procedural surface maps for the Blender aquarium rigs. RGB is in display space."""
import numpy as np
from aquarium_river import RIVER, river_skin, river_fins

PI = np.pi


def smooth(a, b, x):
    t = np.clip((x-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def mix(a, b, t):
    s = t[..., None]
    return np.asarray(a)*(1-s) + np.asarray(b)*s


def field(u, v, scale, seed):
    """Seeded, bilinear noise. Periodic in V so the dorsal UV seam stays closed."""
    n = int(scale)
    rng = np.random.default_rng(seed)
    table = rng.uniform(-1, 1, (n, 2*n))
    x, y = u*2*n, v*n
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    a, b = x-i, y-j
    def row(k):
        return (1-a)*table[k % n, i % (2*n)] + a*table[k % n, (i+1) % (2*n)]
    return (1-b)*row(j) + b*row(j+1)


def scale_grid(x,side):
    """Integrate local row density so the pitch varies without a UV seam."""
    # Tighter rows on cheek, caudal peduncle and along the dorsal ridge.
    dx=42*x+2.4*np.tanh(8*(x-.17))+2.8*np.tanh(8*(x-.73))
    dy=side*16+1.45*np.tanh(8*(side-.18))
    return dx+3,dy+2+.55*np.sin(6*x+.4)+.12*np.sin(12*x+4*side)


def scute_grid(x,side):
    """Five rows of interlocking scutes below the dorsal ridge."""
    return (x-.221)*34, (side-.078)*6.2+.11*np.sin(x*7)


def scale_tip(b):
    return .61*(1-.83*(2*abs(b))**1.66)


def scute_tip(b):
    return .52*np.abs(b)+.17*np.sin(2*PI*b)


def tilapia(u, side, mottling, grain):
    # Rows follow the lateral line. Smaller scales wrap the cheek and tail.
    h = np.cos(PI*side)
    x,y = scale_grid(u,side)
    x += .5*(np.floor(y) % 2)+.019*grain+.061*mottling+.13*np.sin(13*side+21*u)
    b = (y % 1)-.5
    curve = scale_tip(b)/.61
    s = (x-scale_tip(b)) % 1
    rng = np.random.default_rng(927)
    tint = rng.uniform(-1, 1, (24, 50))[np.floor(y).astype(int), np.floor(x-scale_tip(b)).astype(int)]
    # Each embedded root is darker than the exposed, very thin silver edge.
    silver = np.exp(-((s-.815-.045*tint)/.131)**2)*curve*(.87+.34*tint)
    root = (1-smooth(.0,.416,s))*(.40+.60*curve)
    seam = np.exp(-((s-.978)/.042)**2)
    veil = (1-smooth(.32,.5,np.abs(b)))
    exposed = smooth(.129,.236,u+.045*h)*(1-smooth(.809,.87,u))
    micro = np.sin(s*72+1.5*grain)*np.sin(b*12+u*27)
    bars = (.5+.5*np.cos(u*58+1.3*h+.58*mottling))**3
    body = mix([.083,.115,.106], [.47,.512,.479], smooth(.04,.47,side))
    body = mix(body, [.91,.825,.684], smooth(.38,.78,side))
    body += mix([.024,.088,.12], [.096,.031,-.021], .5+.5*np.sin(u*18+side*11))*.68
    body -= (.16*bars*smooth(.2,.29,u)*(1-smooth(.46,.77,side)))[...,None]
    # Chromatophores, pearly shoulders and a line of small sensory pores.
    blue = (.5+.5*np.sin(8*u+side*10+1.1*tint))*(1-smooth(.48,.73,side))
    gloss = (.211*silver-.153*root-.124*seam+.082*tint+.037*micro)*(.60+.40*veil)
    heart = np.exp(-18*(s-.43-.1*tint)**2-14*b*b)
    # A dark interrupted crescent inside each free margin, fading at its tips.
    crescent = np.exp(-109*(s-.59+.89*b*b-.046*tint)**2-14*b*b)
    gloss -= .17*crescent*(.81-.39*tint)
    gloss -= (.09+.15*smooth(.44,.77,u))*heart
    gloss += .071*grain+.047*np.sin(s*19+b*3.8)
    contrast = 1-.61*smooth(.6,.948,side)
    body += (exposed*contrast)[...,None]*(gloss[...,None]+
             mix([.11,.031,-.126],[-.069,.061,.179],blue)*silver[...,None])
    line = (side-.39-.065*np.tanh(16*(u-.51))+.048*np.sin(6*u)+.006*mottling)*18
    pore = np.exp(-40*line*line-50*((x % 1)-.45)**2)*exposed
    body -= (.23*pore)[...,None]
    # Operculum, cheek and lips. Keep a soft transition to the small head scales.
    cheek = (1-smooth(.169,.247,u)) * smooth(.045,.17,side)
    copper = np.exp(-((side-.65)/.159)**2-((u-.175)/.061)**2)
    body = mix(body, [.245,.36,.38], cheek*(.68-.2*mottling))
    body += copper[...,None]*[.258,.081,.019]
    body += (.064*mottling+.048*grain)[...,None]
    # The overlapping cheek plates end in a narrow gill opening. The matching
    # surface displacement follows the same contour in the Blender loft.
    arc = operculum(side)
    opening = smooth(.175,.35,side)*(1-smooth(.76,.901,side))
    dist = u-arc
    edge = np.exp(-(dist/.0045)**2)*opening
    lip = np.exp(-((dist+.008)/.007)**2)*opening
    canal = np.exp(-((u-.17+.61*(side-.41)**2)/.004)**2)*smooth(.4,.5,side)
    arch = (side-.218-.53*((u-.135)/.177)**2)*.22
    brow = np.exp(-(arch/.004)**2)*smooth(.029,.113,u)*(1-smooth(.176,.235,u))
    body -= edge[...,None]*[.305,.319,.276]
    body += lip[...,None]*[.212,.119,.076]
    body -= canal[...,None]*[.095,.162,.168]+brow[...,None]*[.15,.132,.11]
    specks = field(u,side,141,75)
    veins = np.exp(-31*(.69*mottling+.41*specks+.11*grain)**2)
    body += cheek[...,None]*(.184*specks+.202*veins+.092*grain-.05)[...,None]*[.61,.85,1.]
    body += (smooth(.48,.68,side)*cheek)[...,None]*[.13,.024,.006]
    relief = exposed*(.81*silver-.44*root-.54*seam+.12*veil+.085*micro)-.58*edge-.51*pore
    relief += .13*grain+.26*cheek*veins-.48*brow
    roughness = .565-.245*silver*exposed+.13*root*exposed+.053*mottling+.065*grain
    return body, relief+.52*lip-.42*canal, roughness


def operculum(side):
    return .235-.524*(side-.405)**2-.018*np.cos(12*side+1.7)


def pleco(u, side, mottling, grain):
    # Small, irregular head markings open into darker rosettes on the flanks.
    x = u*46+2.4*np.tanh(11*(u-.105))
    y = side*(15.25-4.2*smooth(.14,.4,u))
    x += .31*np.sin(y*1.25+u*8)+.14*mottling+.034*grain
    y += .24*np.sin(x*.88)+.22*mottling+.037*grain
    seeds = np.random.default_rng(459).random((54,23,3))
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    r, t, variation = np.full_like(x,10), np.full_like(x,10), np.zeros_like(x)
    for a in (-1,0,1):
        for b in (-1,0,1):
            shift = seeds[i+a,j+b]
            d = np.hypot(x-i-a-.5-.88*(shift[:,:,0]-.5), y-j-b-.5-.88*(shift[:,:,1]-.5))
            variation = np.where(d<r,shift[:,:,2],variation)
            t = np.minimum(t,np.maximum(r,d))
            r = np.minimum(r,d)
    edge = .155+.069*np.sin(x*2.1+y)+.068*mottling
    spot = 1-smooth(.0,.127+edge,t-r-.03*grain)
    spot = np.maximum(spot, .71*smooth(.39,.68,r))
    fleck = smooth(.23,.85,mottling+.52*grain)
    base = mix([.094,.078,.066],[.244,.207,.161],.72*variation+.19*fleck)
    amber = mix([.499,.355,.194],[.956,.792,.495], .56+.3*mottling-.22*grain)
    body = mix(base, amber, spot*.88)
    # Plate boundaries are independent of pigment. Five long ridges on either side.
    x,y = scute_grid(u,side)
    b = (y % 1)-.5
    x += .32*(np.floor(y) % 2)-scute_tip(b)+.024*grain
    ridge = np.exp(-46*b*b)
    joint = np.exp(-290*(np.abs(b)-.5)**2)
    seam = smooth(.81,1,x % 1)
    bevel = np.exp(-97*((x % 1)-.739)**2)
    plate = smooth(.18,.269,u)*(1-smooth(.784,.942,side))
    tooth = np.exp(-35*((x % 1)-.77)**2)*ridge
    # Restrain broad reflections. The highest points and rows of tiny
    # odontodes break the outline individually in grazing light.
    grit = np.maximum(0,grain+.26*mottling-.29)
    body += (plate*(.137*ridge-.22*seam+.116*bevel-.119*joint+.11*tooth)
             +.06*mottling+.075*grain+.098*grit+.045*fleck)[...,None]
    body = mix(body, [.61,.515,.368], .67*smooth(.77,.96,side))
    relief = plate*(1.32*ridge-1.26*seam+.41*bevel-.55*joint+1.2*tooth)
    relief += .15*grain+.33*grit-.137*spot
    cheek = smooth(.152,.198,u)*(1-smooth(.225,.246,u))
    grooves = (side-.31-.94*(u-.17)+.009*mottling)*24
    cheek *= smooth(-.15,.4,grooves)*(1-smooth(3.05,3.57,grooves))
    ridges = cheek*(np.exp(-34*((grooves % 1)-.3)**2)-.84*np.exp(-38*((grooves % 1)-.6)**2))
    body += (.096*ridges)[...,None]
    relief += .47*ridges
    roughness = .755+.059*mottling+.062*grain-.189*ridge*plate+.09*seam-.098*grit
    return body, relief, roughness


def freshwater_skin(name, color, side, u, v, grain, blotches):
    # Retain the same UV space for the raised scales and painted pattern.
    tone=color.mean(axis=2)
    flank=smooth(.15,.29,u)*(1-smooth(.7,.94,side))
    if name=='common-carp':
        body=mix([.135,.084,.051],[.984,.694,.312],tone)
        belly=smooth(.52,.92,side)
        body=mix(body, tone[...,None]*[1.19,1.09,.86],belly)
        line=np.exp(-((side-.467+.031*np.sin(7*u))/.012)**2)
        return body-(.14*flank*line)[...,None]+.045*grain[...,None]+[.035,.038,.012]
    if name=='nile-tilapia':
        bars=(.5+.5*np.sin(86*u+1.3*side+.71*blotches))**2
        body=mix([.058,.092,.113],[1.06,1.035,.921],tone)
        body+=flank[...,None]*(.069-.193*bars+.052*grain)[...,None]
        return body+(.065*np.sin(41*u+11*side)*flank)[...,None]*[.95,.73,-.13]
    # Broken ink-black patches over gold and silver, smaller flecks on the back.
    spots=field(u,v,46,53)+.41*field(u,v,79,54)+.25*blotches+.18*grain
    mask=smooth(.015,.39,spots)*smooth(.11,.32,u)*(1-smooth(.63,.8,side))
    mask+=.8*np.exp(-((u-.228+.09*(side-.33))/.017)**2-((side-.37)/.116)**2)
    body=mix([.196,.195,.123],[1.45,1.34,.69],tone)
    body=mix(body,tone[...,None]*[1.21,1.18,1.07],smooth(.45,.79,side))
    return mix(body,[.04,.043,.055],np.clip(mask*.96,0,.96))+.067*grain[...,None]


def skin_maps(armour,name=None):
    ny,nx = 768,1536
    v, u = np.mgrid[0:ny,0:nx]
    u, v = u/(nx-1)*.85, v/(ny-1)
    side = np.arccos(np.cos(2*PI*v))/PI
    blotches = field(u,v,19,30)+.62*field(u,v,42,32)+.31*field(u,v,95,34)
    grain = field(u,v,440,94)+.55*field(u,v,265,41)
    color, relief, roughness = (pleco if armour else tilapia)(u,side,blotches,grain)
    # Contact shading under the orbital rim, with no painted pupil or catchlight.
    if name in RIVER:
        color, relief, roughness = river_skin(name,u,side,grain,blotches,relief,roughness,mix,smooth)
    elif name in EYES:
        color=freshwater_skin(name,color,side,u,v,grain,blotches)
    x,_,_,r,_ = EYES.get(name,PLECO_EYE if armour else TILAPIA_EYE)
    y = .294 if armour else .363
    orbit = np.hypot((u-x)/r, (side-y)*(.293 if armour else .315)/r)
    color *= (1-.49*np.exp(-1.87*(orbit-.69)**2))[...,None]
    dy, dx = np.gradient(relief)
    normal = np.stack([-dx,-dy,np.full_like(dx,(.90 if armour else 1.07)*1024/nx)],axis=2)
    normal = .5+.5*normal/np.linalg.norm(normal,axis=2)[...,None]
    # Derive the glints from the full relief, before area filtering. Three
    # source texels span two output texels along each axis (1536 -> 1024).
    def reduce_axis(a,axis):
        lo,mid,hi=np.moveaxis(a,axis,0).reshape(-1,3,a.shape[1-axis]).transpose(1,0,2)
        pair=np.stack((2*lo+mid,mid+2*hi),axis=1)/3
        return np.moveaxis(pair.reshape(-1,a.shape[1-axis]),0,axis)
    def filtered(a):
        return reduce_axis(reduce_axis(a,0),1)
    rim=np.clip(np.hypot(dx,dy)*1.34,0,1)
    packed = np.zeros((512,1024,3))
    # Short-range cavity occlusion from the two principal scales of relief.
    # Clamp longitudinal samples at the muzzle; V wraps around the back.
    cavity=np.zeros_like(relief)
    for width in (2,6):
        prior=np.maximum(np.arange(nx)-width,0)
        following=np.minimum(np.arange(nx)+width,nx-1)
        average=(relief[:,prior]+relief[:,following]+np.roll(relief,width,0)+np.roll(relief,-width,0))*.25
        cavity+=np.maximum(0,average-relief)
    packed[:,:,0]=filtered(np.clip(1-.47*cavity,.45,1))
    packed[:,:,1] = filtered(np.clip(roughness+rim*.12-.038,.19,.92))
    metal=.44 if name=='shiner' else .0 if armour else .065
    packed[:,:,2] = metal*filtered(1.15-.65*rim)
    return color, normal, packed


# Normalized to snout-to-tail length. The reference cutouts have visible
# spans of 1477 and 1445 px respectively. Keep sockets and pupils distinct.
# (centre x, height, iris radius, outer socket radius, pupil radius)
TILAPIA_EYE = (.118, .036, 37/1477, 47/1477, 19/1477)
PLECO_EYE = (.140, .043, 20/1445, 24/1445, 9.5/1445)


EYES = {
    **{name:spec[2] for name,spec in RIVER.items()},
    'nile-tilapia':(.117,.039,.021,.027,.0125),
    'common-carp':(.098,.031,.013,.017,.007),
    'blackberry':(.121,.027,.025,.032,.014),
}


def iris_map(armour,name=None):
    y,x = np.mgrid[-1:1:256j,-1:1:256j]
    _,_,iris,_,pupil = EYES.get(name,PLECO_EYE if armour else TILAPIA_EYE)
    radius = np.hypot(x,y)
    angle = np.arctan2(y,x)
    phase = angle+.024*np.sin(7*angle+radius*14)
    fibers = .38*np.sin(113*phase)+.24*np.sin(45*angle+.6*np.sin(23*phase))+.34*np.cos(76*phase)
    grain = field(x,y,63,131)
    aperture = radius-pupil/iris
    ring = np.exp(-((aperture-.045)/.036)**2)
    if name in EYES:
        hue=RIVER[name][3] if name in RIVER else {'nile-tilapia':[.68,.59,.42],'common-carp':[1,.76,.36],
             'blackberry':[.98,.69,.136]}[name]
        tone=mix([.068,.07,.05],hue,.6-.32*y+.37*fibers+.139*grain)
        tone*=1-.48*np.exp(-((radius-.82)/.058)**2)[...,None]
        tone+=ring[...,None]*[.48,.35,.128]
    elif armour:
        # A small round pupil and narrow gold annulus on a dark flecked iris.
        tone = mix([.084,.063,.058],[.434,.351,.244],.36-.26*y+.45*fibers+.22*grain)
        tone += np.exp(-((radius-.81)/.075)**2)[...,None]*[.101,.094,.083]
        tone += ring[...,None]*[.711,.537,.215]
    else:
        # Deep copper iris, orange pupil edge, blue-grey outer limbus.
        tone = mix([.118,.019,.011],[.817,.145,.039],.63-.28*y+.34*fibers+.085*grain)
        tone = mix(tone,[.051,.155,.19],smooth(.76,.94,radius))
        tone += ring[...,None]*[.676,.412,.071]
    tone *= ((1-.73*smooth(.89,.997,radius))*(1-.54*smooth(.23,.9,y)))[...,None]
    black = mix([.002,.003,.006],[.012,.023,.034],smooth(-.22,.4,y))
    return mix(black,tone,smooth(-.012,.014,aperture))


# Lower half of the fin atlas holds the dorsal sail. The tail and paired
# fins each have a separate quarter to keep the markings aligned to the rays.
FIN_UV = {'sail':(0,0,512,256),'tail':(0,256,256,256),'pair':(256,256,256,256)}
SPINY = {'tilapia','nile-tilapia','blackberry','bluegill','redear','european-perch',
         'oscar','largemouth-bass','jack-dempsey','african-jewel-cichlid','mayan-cichlid','peacock-bass'}


def fin_atlas(armour,name=None):
    rgba = np.zeros((512,512,4))
    for kind,(x,y,w,h) in FIN_UV.items():
        v,u = np.mgrid[:h,:w]
        v,u = np.clip((v-3)/(h-7),0,1),np.clip((u-3)/(w-7),0,1)
        rays = {'tail':18,'sail':13 if armour else 21,'pair':11}[kind]
        noise = field(u,v,61,13)
        lane = u*rays
        along = v*(5.3 if armour else 6.7)+.34*np.sin(7*u)+.092*noise+.23*np.cos(np.floor(lane)*29)
        fork=.21*smooth(.48,.96,v)
        gap=np.abs((lane+.5)%1-.5)
        branch=np.exp(-262*(gap-fork)**2)
        hard=(u<.55) if kind=='sail' and name in SPINY else False
        ray=np.where(hard,np.exp(-85*gap**2),branch)
        weave = .056*np.cos(4*PI*lane+.3*noise)
        if armour:
            blot = smooth(.5,1.04,np.hypot(.86*np.sin(PI*lane),np.cos(PI*along))+.16*noise)
            tone = mix([.143,.107,.078],[.777,.617,.368],1-.96*blot)
            tone += (.114*ray+.051*noise+weave)[...,None]
        else:
            bars = smooth(-.56,.55,np.cos(2*PI*along+.37*noise))
            if kind=='sail':
                strength = smooth(.1,.62,u)
                bars = bars*strength+(1-strength)*(.36+.28*v)
            tone = mix([.095,.151,.179],[.493,.533,.491],bars*.82+.14*noise)
            if kind=='pair':
                tone = mix(tone,[.534,.238,.145],.72-.28*v)
            tone += (.427*ray+.056*noise+weave)[...,None]
            rim = smooth(.91,.996,v+.023*np.cos(lane*5))
            tone = mix(tone,[.884,.243,.156],rim*(.83 if kind=='tail' else .43))
        if name in RIVER:
            tone=river_fins(name,kind,u,v,ray,noise,weave,mix,smooth)
        elif name=='common-carp':
            tone=mix([.30,.152,.08],[.94,.664,.35],.28+.29*v+ray*.38+noise*.12+weave)
            tone-=.12*np.sin(u*PI)[...,None]
        elif name=='blackberry':
            dots=smooth(.31,.57,np.sin(PI*lane)**2*np.sin(PI*along)**2+.16*noise)
            if kind=='pair':
                dots*=.25
            tone=mix([.82,.715,.38 if kind=='pair' else .51],[.04,.055,.067],dots)
            tone+=(.18*ray+.13*noise+weave-.145*v)[...,None]
        elif name=='nile-tilapia':
            bars=.27*np.cos(2*PI*along) if kind!='pair' else .04*np.cos(2*PI*along)
            tone=mix([.122,.118,.106],[.744,.692,.558],.41+bars+.12*noise+.23*ray)
            if kind=='tail':
                tone+=smooth(.78,1,v)[...,None]*[.25,.072,.039]
        if kind=='pair':
            socket = 1-smooth(.0,.18,v+.024*noise)
            tone = mix(tone,[.085,.058,.055],socket*.78)
        region = rgba[y:y+h,x:x+w]
        region[:,:,:3] = tone
        region[:,:,3] = .88+.12*ray-.195*v+.036*noise
    return rgba
