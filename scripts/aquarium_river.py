"""River collection. Section and fin coordinates are fractions of total length."""
from math import sin, cos, pi
import numpy as np
import aquarium_backwater as lake
import aquarium_ambush as ambush

CATS = {'white-catfish','yellow-bullhead',lake.CHANNEL,lake.WALK}
# length in metres, transverse sections (station, crown, belly, half-beam),
# eye (x, elevation, iris, socket, pupil), iris tint, caudal spread and fork,
# dorsal / anal fins (start, end, height, sweep, ray count).
RIVER = {
    **ambush.AMBUSH,
    **lake.BACKWATER,
    'european-perch':(.32,[
        (0,.006,-.025,.012),(.1,.064,-.074,.052),(.28,.151,-.112,.087),
        (.43,.16,-.13,.087),(.62,.112,-.115,.066),(.76,.053,-.058,.035),(.85,.04,-.04,.018)],
        (.108,.034,.021,.027,.012),[.98,.69,.24],(.15,.041),
        [(.277,.569,.12,.052,14),(.59,.753,.091,.065,13),(.605,.737,-.10,.059,9)]),
    'redear':(.26,[
        (0,.012,-.018,.011),(.11,.126,-.11,.066),(.27,.186,-.162,.087),
        (.44,.202,-.183,.088),(.59,.178,-.15,.064),(.753,.061,-.066,.028),(.85,.052,-.06,.02)],
        (.104,.04,.024,.031,.013),[.94,.46,.19],(.16,.018),
        [(.284,.588,.078,.065,10),(.58,.739,.106,.104,13),(.50,.715,-.1,.105,12)]),
    'grass-carp':(.62,[
        (0,.004,-.024,.013),(.09,.063,-.065,.062),(.23,.103,-.106,.085),
        (.37,.115,-.117,.09),(.57,.099,-.096,.077),(.76,.058,-.054,.04),(.85,.054,-.045,.026)],
        (.075,-.012,.011,.0145,.006),[.94,.815,.45],(.138,.062),
        [(.445,.569,.075,.071,9),(.635,.75,-.068,.058,9)]),
    'bluegill':(.22,[
        (0,.01,-.014,.012),(.109,.138,-.121,.061),(.285,.23,-.184,.083),
        (.43,.235,-.193,.084),(.583,.189,-.155,.064),(.73,.067,-.066,.034),(.85,.051,-.054,.023)],
        (.106,.047,.029,.034,.016),[.97,.718,.31],(.174,.029),
        [(.304,.596,.073,.059,10),(.586,.717,.115,.128,13),(.5,.697,-.112,.109,13)]),
    'white-catfish':(.46,[
        (0,.014,-.022,.016),(.034,.041,-.041,.067),(.06,.052,-.052,.083),(.19,.092,-.088,.111),
        (.34,.116,-.121,.095),(.50,.106,-.108,.076),(.68,.082,-.062,.048),(.85,.048,-.045,.021)],
        (.093,.018,.012,.016,.007),[.76,.69,.54],(.126,.062),
        [(.29,.394,.089,.062,7),(.64,.745,.045,.043,6),(.547,.753,-.058,.04,20)]),
    'mayan-cichlid':(.3,[
        (0,.012,-.024,.018),(.103,.12,-.105,.061),(.25,.201,-.154,.086),
        (.424,.217,-.169,.093),(.59,.185,-.156,.082),(.751,.068,-.064,.047),(.85,.067,-.061,.036)],
        (.146,.041,.026,.033,.015),[1,.556,.09],(.139,-.016),
        [(.245,.552,.087,.067,15),(.545,.742,.116,.119,12),(.475,.71,-.098,.133,12)]),
    'yellow-bullhead':(.32,[
        (0,.024,-.024,.022),(.037,.051,-.044,.083),(.08,.064,-.063,.111),(.23,.103,-.1,.128),
        (.343,.117,-.123,.112),(.51,.105,-.101,.079),(.688,.099,-.084,.05),(.85,.056,-.056,.031)],
        (.104,.026,.015,.02,.008),[.69,.674,.47],(.110,-.024),
        [(.322,.46,.101,.066,7),(.629,.799,.029,.022,6),(.49,.796,-.056,.028,24)])
}

# Back, flank, belly, fin membrane, fin rays
PALETTES = {
    **ambush.COLORS,
    **lake.COLORS,
    'european-perch':('333b25','baa24e','fff1d8','a32c0b','ffb239'),
    'redear':('3c3424','bc9952','ffa829','564024','d9b85c'),
    'grass-carp':('393826','aba182','eae4dd','554a38','c1b598'),
    'bluegill':('152928','618e83','ff9313','342d25','e9c456'),
    'white-catfish':('333635','a4997c','ffe8de','522f2e','ca9e94'),
    'mayan-cichlid':('453722','bc8636','d6863e','832f22','f6954d'),
    'yellow-bullhead':('322920','ac7b1a','ffdb61','402422','b68451')
}


def palette(name):
    return [np.frombuffer(bytes.fromhex(c),np.uint8)/255 for c in PALETTES[name]]


def river_skin(name,u,s,grain,noise,relief,rough,mix,smooth):
    if name in ambush.AMBUSH:
        return ambush.skin(name,u,s,grain,noise,relief,rough,mix,smooth,palette(name))
    if name in lake.BACKWATER:
        return lake.skin(name,u,s,grain,noise,relief,rough,mix,smooth,palette(name))
    back,flank,belly,_,_=palette(name)
    color=mix(back,flank,smooth(.03,.54,s))
    color=mix(color,belly,smooth(.45,.83,s))
    if name in CATS:
        # Naked skin: diffuse cloudy pigment, minute irregular pores and a sensory line.
        line=np.exp(-((s-.43-.06*np.sin(4*u)+.005*noise)/.01)**2)
        color+=(.065*noise+.032*grain+.043*line)[...,None]
        return color,.072*grain+.04*noise-.083*line,.41+.056*noise+.04*grain
    gate=smooth(.18,.29,u)*(1-smooth(.7,.82,u))*(1-smooth(.52,.79,s))
    if name in ('european-perch','mayan-cichlid'):
        maya=name=='mayan-cichlid'
        t=u*(81 if maya else 70)+.84*np.sin(6*s)+.23*noise
        stripe=smooth(.04,.77,np.cos(t)+(.36 if maya else .43-s*.81))
        color=mix(color,[.069,.078,.063],stripe*gate*(.84 if maya else .88))
        if maya:
            spot=np.hypot((u-.798)/.03,(s-.445)/.131)+.097*noise
            color=mix(color,[.99,.79,.29],1-smooth(1.19,1.4,spot))
            color=mix(color,[.065,.059,.052],1-smooth(.76,.96,spot))
            color=mix(color,[.85,.249,.115],(1-smooth(.18,.38,u))*smooth(.4,.75,s)*.8)
    if name in ('bluegill','redear'):
        blue=name=='bluegill'
        freckle=np.cos(u*263+.9*noise)*np.sin(104*s+.5*noise)
        bars=.5+.5*np.cos(u*89+.48*noise+1.4*s)
        speck=smooth(.24,.75,freckle)
        color*=1-(gate*(.46*bars**2+.11*speck if blue else .63*speck+.14*bars))[...,None]
        azure=(1-smooth(.19,.31,u))*np.exp(-((s-.51)/.198)**2)
        color=mix(color,[.19,.806,.845],azure*(.56 if blue else .38)*(.83+freckle))
        dx=u-(.26 if blue else .241)
        spot=np.hypot(dx/.029,(s-.46)/.052)+.052*noise
        if not blue:
            color=mix(color,[1,.129,.025],smooth(.006,.024,dx)*(1-smooth(1.22,1.49,spot)))
        color=mix(color,[.034,.044,.054],1-smooth(.88,1.073,spot))
    color+=((.61 if name=='grass-carp' else .4)*relief+.052*noise+.026*grain)[...,None]
    return color,relief,rough


def river_fins(name,kind,u,v,ray,noise,weave,mix,smooth):
    if name in ambush.AMBUSH:
        return ambush.web(name,kind,u,v,ray,noise,weave,mix,smooth,palette(name))
    if name in lake.BACKWATER:
        return lake.web(name,kind,u,v,ray,noise,weave,mix,smooth,palette(name))
    _,_,_,dark,light=palette(name)
    if name=='european-perch' and kind=='sail':
        dark,light=[.24,.219,.13],[.9,.792,.48]
    t=.32+.51*ray+.14*v+.066*noise+weave
    if name=='redear':
        t-=.49*smooth(.45,.8,np.sin(42*u)**2*np.sin(21*v+u)**2)
    if name=='mayan-cichlid':
        t+=.17*np.sin(56*v+6*u)
    return mix(dark,light,t)


def river_fans(name,path,fan,sections,spine,hinged):
    _,_,_,_,caudal,fins=RIVER[name]
    spread,fork=caudal or (0,0)
    def body(x):
        return lake.chain_weight(x) if name in lake.FLEX else spine(x,False)
    # Use the longest exposed ray, allowing for rounded corners and the lips.
    taper=.034 if name in CATS or name in ('redear','bluegill') else .013
    def margin(a):
        return fork*abs(a)**1.25-taper*abs(a)**10
    tip=.999 if name in ambush.GARS else .991
    origin=tip-max(margin(i/9) for i in range(10))
    def tail(u,v,r):
        a=u*2-1
        edge=origin+margin(a)
        x=.792+(edge-.792)*v
        root=.026 if name in ambush.GARS+ambush.PIKES else .042
        y=a*(root+(spread-root)*v)*(1-.12*v*abs(a)**8)
        if name in ambush.GARS:
            y+=.012*v
        return (x,y,.004*v*r),body(x)
    if name==lake.EEL:
        lake.eel_fringe(fan,path,sections)
    else:
        fan(18,tail,'tail')
    for start,end,height,sweep,n in fins:
        def sail(u,v,r):
            root=start+(end-start)*u
            upper=height>0
            spiny=upper and start<.35 and name not in CATS
            y=sections(path,root)[0 if upper else 1]*.918
            shape=(.12+.88*sin(pi*u)**.51) if not spiny else (.79+.28*sin(pi*u)-.32*u)
            if name in ('bluegill','redear') and start>.48:
                shape=.16+.95*sin(pi*u)**.64+.16*u
            if name=='oscar':
                shape=.15+1.13*sin(pi*u)**.64+.37*u
            if name=='mayan-cichlid' and start>.4:
                shape=.25+.83*u
            if spiny and name=='european-perch':
                shape*=.72+.28*r*v+.28*(1-v)
            if spiny and name in (ambush.JACK,ambush.BASS):
                shape*=1-.24*(1-r)*v
            if name==ambush.JACK and start>.4:
                shape=.22+.72*sin(pi*u)**.69+.38*u
            x=root+sweep*v*(.62+.65*u)
            if name=='oscar':
                x+=.076*v*sin(pi*u)**2
                y*=1-.27*v*u**4
            bones=body(root)
            if name in lake.RIBBONS and (upper or name=='oscar'):
                bones=lake.ribbon(name,root,v,upper,bones)
            elif name not in lake.FLEX and upper and start<.4:
                bones=hinged(bones,'Dorsal',v*.98)
            return (x,y+height*shape*v,.003*r*v),bones
        fan(n,sail,'pair' if name=='european-perch' and height<0 else 'sail')
    for side,k in [('L',1),('R',-1)]:
        for pelvic in (False,True):
            if pelvic and name in lake.FLEX:
                continue
            x0=(.437 if name in CATS or name=='grass-carp' else .297) if pelvic else .254
            if name in ambush.AMBUSH:
                x0=ambush.roots(name)[int(pelvic)]
            if name==lake.EEL:
                x0=.151
            elif name in (lake.SUCKER,'shiner','bowfin') and pelvic:
                x0=.412
            _,low,width=sections(path,x0)
            def pair(u,v,r):
                wide=sin(pi*u)**.56
                x=x0+v*(.113+.06*wide+.04*u)
                if pelvic:
                    y=low*.88-v*(.016+.06*(1-u)*wide)
                    z=.027+.04*v+.02*v*u
                else:
                    y=low*.285+.014*(2*u-1)+v*((u-.62)*.103-.021*wide)
                    z=width*.92+v*(.026+.04*wide+.003*r)
                    if name in CATS:
                        y=low*.48-.017*v-.061*u*v
                        z+=v*(u-.29)*.108
                if name in ambush.GARS+ambush.PIKES:
                    x=x0+.58*(x-x0)
                    if pelvic:
                        y=low*.86-.026*v*(1.3-u)
                        z=.012+.038*v
                    else:
                        y=low*.43+.009*(2*u-1)+v*((u-.62)*.052-.011*wide)
                        z=width*.83+v*(.021+.019*wide+.002*r)
                if name==lake.EEL:
                    x=x0+.51*(x-x0)
                    y*=.44
                    z=width*.91+.45*(z-width*.91)
                bone=('Ventral' if pelvic else 'Pectoral')+side
                return (x,y,k*z),hinged(body(x0),bone,min(1,v*1.4))
            fan(11,pair)


def barbels(face,k,rgb,name):
    for i,(reach,drop,bend) in enumerate([(.126,.148,.102),(.061,.133,.004),(.035,.152,-.01),(.074,-.069,-.009)]):
        def filament(u,v):
            radius=.0044*(1-.953*u)
            x=.041+bend*u*u-.038*sin(pi*u)+radius*cos(2*pi*v)
            y=(-.029 if i!=3 else .013)-drop*u+.009*sin(pi*u)+radius*sin(2*pi*v)
            z=k*((.046 if i in (0,3) else .019*i)+reach*u)
            if name in (lake.CHANNEL,lake.WALK):
                # Long probing maxillary barbels, two shorter pairs below.
                y*=.71 if name==lake.CHANNEL else .61
                x+=.016*(1-u)
                if name==lake.WALK:
                    x-=.092*u if i==0 else .024*u
                    z*=1+.46*u
            color=rgb(0xb99562 if i in (1,2) else 0x4c3826)
            return (x,y,z),color,{'Head':1-u,('WhiskerL' if k>0 else 'WhiskerR'):u}
        face.grid(24,8,filament,reverse=k<0)
