"""Lip landmarks in body-length units; snout and mouth share one surface."""
from math import cos, pi, sin, sqrt

# Corner station, centre and corner elevation, lip radius, lower jaw lead,
# upper lip pigment and lighter ventral skin. The two suction discs use
# separate ventral geometry instead of an end-on gape.
MOUTHS = {
    'tilapia':               (.069,-.007,-.024,.0053, .001,0x70645b,0xb69c82),
    'nile-tilapia':          (.076,-.008,-.025,.0062, .001,0x766657,0xb6a184),
    'common-carp':           (.061,-.018,-.028,.0072,-.001,0x996733,0xd29e62),
    'blackberry':            (.148, .000,-.054,.0043, .004,0x676139,0xbfa87d),
    'european-perch':        (.112,-.005,-.039,.0040, .002,0x73663f,0xc8b686),
    'redear':                (.058,-.004,-.021,.0041, .001,0x806039,0xd7a057),
    'grass-carp':            (.052,-.011,-.022,.0044, .000,0x786948,0xb9ac87),
    'bluegill':              (.046,-.004,-.021,.0036, .001,0x53634b,0xc29e62),
    'white-catfish':         (.079,-.007,-.021,.0044,-.002,0x716455,0xbdb39d),
    'mayan-cichlid':         (.091,-.005,-.036,.0061, .002,0x92522f,0xdb8950),
    'yellow-bullhead':       (.081,-.009,-.018,.0053,-.003,0x775122,0xd1ab56),
    'channel-catfish':       (.088,-.009,-.024,.0044,-.003,0x675d51,0xb5a283),
    'oscar':                 (.118,-.005,-.048,.0071, .004,0x573c2b,0xa97755),
    'american-eel':          (.061,-.002,-.009,.0027, .003,0x694326,0xc99965),
    'walking-catfish':       (.073,-.005,-.017,.0042, .000,0x574742,0xb28a77),
    'shiner':                (.042, .003,-.015,.0031, .002,0x906421,0xe0bb68),
    'largemouth-bass':       (.176, .003,-.056,.0060, .006,0x5d5c34,0xb2a576),
    'bowfin':                (.108,-.006,-.024,.0048, .002,0x685530,0xac9268),
    'african-jewel-cichlid': (.066,-.003,-.025,.0049, .001,0x9c321f,0xe5814e),
}


def seam(name, x):
    reach, front, end, *_ = MOUTHS[name]
    t = min(1, x/reach)
    return front+(end-front)*t*(.60+t*(1.08-.68*t))


def muzzle(name, x, section):
    top, low, beam = section
    if x >= .022 or name not in MOUTHS:
        return section
    f = sqrt(max(0, 1-((x-.022)/.022)**2))
    mid = seam(name, x)
    return mid+(top-mid)*f, mid+(low-mid)*f, beam*f


def jaw_weight(name, x, y):
    reach = MOUTHS[name][0]
    return min(1, max(0, .5+(seam(name, x)-y)/.012))*max(0, 1-(x/reach)**2)


def folds(face, name, section, rgb):
    reach, _, _, radius, lead, upper, lower = MOUTHS[name]
    # The opening is a flexible, recessed strip between two tapered folds.
    # Follow the actual elliptical cheek around to the hinge on either side.
    def contour(u, v):
        t = 2*u-1
        x = reach*t*t
        y = seam(name, x)
        top, low, beam = muzzle(name, x, section(x))
        lateral = beam*sqrt(max(0, 1-((2*y-top-low)/max(.00001,top-low))**2))
        z = lateral if t>0 else -lateral
        phi = pi*.5*min(1, abs(t)*2.1)
        nx, nz = -cos(phi), sin(phi)*(1 if t>0 else -1)
        a = 2*v-1
        fade = (1-t*t)**.72
        size = radius*fade
        ridge = sin(pi*abs(a))**.82
        overhang = (.009 if name=='common-carp' else .0015)*fade**3
        depth = overhang+size*(.31+ridge-.82*abs(a)**4)-lead*a*fade**3
        # The inner web stretches on inhalation. Keep the wet, pigmented
        # rims on the jaw bones and confine the stretch to the dark mucosa.
        lining = min(1, max(0, (abs(a)-.18)*4.4))
        shade = rgb(0x271712).lerp(rgb(upper if a>0 else lower), lining)
        shade *= .83+.16*ridge+.036*sin(93*t+2*a)
        weight = (1-t**4)*(.5-.5*max(-1,min(1,a*5)))
        return (x+nx*depth,y+2.04*a*size,z+nz*depth),shade,{'Head':1-weight,'Jaw':weight}
    face.grid(96,20,contour,reverse=True)
