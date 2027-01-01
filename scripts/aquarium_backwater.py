"""Backwater anatomy and pigment for the nine additional aquarium species."""
from math import pi, sin, cos
import numpy as np

EEL='american-eel'
WALK='walking-catfish'
CHANNEL='channel-catfish'
JEWEL='african-jewel-cichlid'
BASS='largemouth-bass'
SUCKER='lake-sucker'
FLEX={EEL,WALK}
BARE={EEL,WALK,CHANNEL}
# Same units and eye measurements as aquarium_river. The eel has a continuous
# marginal fin instead of separate caudal, dorsal and anal fans.
BACKWATER={
    CHANNEL:(.53,[(0,.008,-.019,.018),(.036,.034,-.041,.05),(.09,.052,-.055,.071),(.206,.088,-.074,.095),
        (.35,.109,-.101,.092),(.55,.092,-.087,.068),(.728,.062,-.045,.04),(.85,.041,-.039,.021)],
        (.102,.004,.014,.019,.0085),[.83,.73,.57],(.143,.092),
        [(.32,.457,.116,.065,8),(.648,.765,.035,.03,6),(.525,.774,-.081,.047,22)]),
    'oscar':(.31,[(0,.016,-.025,.019),(.091,.1,-.113,.074),(.246,.203,-.176,.116),
        (.413,.221,-.197,.124),(.59,.206,-.179,.094),(.755,.089,-.081,.048),(.85,.073,-.066,.026)],
        (.133,.024,.028,.036,.015),[1,.58,.185],(.166,-.063),
        [(.26,.719,.093,.123,31),(.422,.712,-.095,.119,19)]),
    EEL:(.61,[(0,.012,-.009,.008),(.044,.028,-.022,.023),(.128,.042,-.032,.036),
        (.334,.044,-.039,.043),(.547,.043,-.033,.037),(.78,.034,-.025,.024),(.905,.018,-.015,.013),(.967,.002,-.002,.002)],
        (.042,.011,.0085,.0107,.0056),[.98,.695,.243],None,[]),
    WALK:(.37,[(0,.013,-.019,.026),(.026,.031,-.03,.062),(.065,.041,-.043,.083),(.17,.065,-.059,.093),
        (.33,.079,-.076,.078),(.55,.077,-.065,.059),(.743,.067,-.052,.036),(.85,.048,-.042,.022)],
        (.081,.002,.011,.014,.007),[.545,.635,.684],(.088,-.049),
        [(.284,.81,.054,.046,56),(.422,.811,-.053,.044,42)]),
    SUCKER:(.34,[(0,.001,-.04,.016),(.031,.036,-.057,.037),(.098,.068,-.085,.056),(.218,.111,-.102,.087),
        (.392,.144,-.131,.102),(.561,.124,-.093,.079),(.758,.059,-.052,.035),(.85,.055,-.05,.022)],
        (.1,.004,.015,.02,.009),[.935,.666,.242],(.149,.054),
        [(.392,.606,.117,.077,12),(.601,.73,-.099,.056,10)]),
    'shiner':(.14,[(0,.011,-.016,.009),(.084,.054,-.061,.037),(.212,.106,-.094,.061),
        (.395,.133,-.114,.064),(.562,.103,-.095,.056),(.766,.044,-.04,.024),(.85,.041,-.039,.017)],
        (.079,.014,.022,.03,.012),[1,.758,.194],(.155,.084),
        [(.465,.597,.085,.078,9),(.523,.736,-.077,.055,13)]),
    BASS:(.43,[(0,.038,-.046,.022),(.103,.093,-.094,.073),(.247,.122,-.111,.086),
        (.407,.146,-.127,.097),(.574,.142,-.114,.084),(.74,.061,-.059,.048),(.85,.046,-.045,.023)],
        (.119,.052,.018,.022,.011),[.795,.721,.51],(.142,.034),
        [(.347,.528,.062,.052,10),(.527,.709,.084,.071,14),(.559,.699,-.072,.066,11)]),
    'bowfin':(.50,[(0,.016,-.026,.016),(.068,.055,-.055,.062),(.196,.079,-.076,.091),
        (.342,.095,-.089,.095),(.595,.092,-.076,.071),(.739,.073,-.061,.042),(.85,.047,-.052,.025)],
        (.073,.023,.012,.016,.007),[.736,.538,.214],(.112,-.066),
        [(.296,.808,.057,.049,48),(.629,.737,-.041,.043,10)]),
    JEWEL:(.15,[(0,.013,-.02,.011),(.111,.091,-.087,.048),(.247,.147,-.139,.072),
        (.393,.182,-.158,.079),(.585,.15,-.125,.062),(.742,.067,-.061,.039),(.85,.06,-.056,.018)],
        (.108,.029,.027,.033,.016),[1,.635,.196],(.166,-.04),
        [(.246,.71,.077,.114,27),(.518,.707,-.085,.093,12)])
}

COLORS={
    CHANNEL:('342d26','998970','fce6ce','453137','bd986c'),
    'oscar':('20201d','423a2c','9c6430','1b1916','a47b4e'),
    EEL:('241812','925e24','f9e3af','482818','aa782c'),
    WALK:('1d1c24','625043','b6a387','291d29','95756a'),
    SUCKER:('493522','a88343','ece1c3','8e683b','ebd6a3'),
    'shiner':('64420f','f3bc37','fff6ed','af7224','fff29a'),
    BASS:('283127','909144','f4e7c9','3b3826','c7b978'),
    'bowfin':('221f19','736037','e3cea1','36271d','a89143'),
    JEWEL:('94190e','ed3217','c0160e','771525','ff4521')
}


def dots(x,y,noise):
    return np.exp(-10*(np.sin(pi*x+.14*noise)**2+np.sin(pi*y+.23*noise)**2))


def skin(name,u,s,grain,noise,relief,rough,mix,smooth,palette):
    back,flank,belly,_,_=palette
    color=mix(back,flank,smooth(.015,.47,s))
    color=mix(color,belly,smooth(.47,.79,s))
    gate=smooth(.13,.27,u)*(1-smooth(.76,.86,u))
    if name in BARE:
        # Fine pores and the pale sensory canal are separate from pigment.
        canal=np.exp(-((s-.431+.024*np.sin(7*u)+.009*noise)/.015)**2)
        color+=(.028*grain+.044*noise+.067*canal)[...,None]
        if name==CHANNEL:
            rng=np.random.default_rng(49)
            for x,y,r in rng.uniform([.27,.214,.0017],[.815,.625,.0052],(42,3)):
                border=(u-x)**2+((s-y)*.285)**2
                color*=1-(.94*np.exp(-border/(r*r)))[...,None]
        if name==WALK:
            color+=(.061*noise+.04*np.sin(u*292+s*99)*np.sin(154*s+noise))[...,None]
        if name==EEL:
            color+=.097*np.exp(-((s-.37)/.028)**2)[...,None]
        return color,.068*grain+.038*noise-.06*canal,.39+.052*grain+.06*noise
    if name=='oscar':
        veins=np.sin(39*u+2.7*np.sin(7*s)+.53*noise)+.39*np.sin(76*u+7*s+noise)
        t=smooth(.34,1,veins+.52*noise)*smooth(.135,.244,u)*(1-smooth(.58,.756,u))
        color=mix(color,[1,.29,.048],t)
        eye=np.hypot((u-.806)/.026,(s-.387)/.112)+.052*noise
        color=mix(color,[1,.34,.056],1-smooth(1,1.22,eye))
        color=mix(color,[.037,.032,.029],1-smooth(.67,.83,eye))
    elif name==JEWEL:
        for x in (.234,.526):
            spot=np.hypot((u-x)/.029,(s-.423)/.065)+.158*noise
            color=mix(color,[.085,.086,.101],1-smooth(.41,1.14,spot))
        pearls=dots(u*29+.45*np.floor(s*13),s*13,noise)
        color=mix(color,[.21,.93,1],smooth(.003,.29,pearls)*smooth(.081,.17,u))
    elif name=='shiner':
        line=s-.396+.102*np.cos(u*4.5)+.004*noise
        color*=1-(.71*np.exp(-(line/.014)**2)*gate)[...,None]
        color+=(.21*np.exp(-((line+.076)/.083)**2))[...,None]
        rough-=.215
    elif name==BASS:
        stripe=np.exp(-((s-.446+.035*np.sin(6*u)+.016*noise)/.072)**2)
        color=mix(color,[.083,.112,.057],stripe*(.76+.15*noise+.14*np.cos(82*u))*smooth(.122,.237,u))
        color-=(.094*gate*np.cos(109*u+noise+1.72*s)**2)[...,None]
    else:
        color+=(.071*noise+.031*grain)[...,None]
        if name==SUCKER:
            color-=(gate*.167*np.exp(-((s-.448)/.056)**2))[...,None]
    color+=(.046*noise+.033*grain+.31*relief)[...,None]
    return color,relief,rough


def web(name,kind,u,v,ray,noise,weave,mix,smooth,palette):
    dark,bright=palette[-2:]
    color=mix(dark,bright,.25+.26*v+.45*ray+.086*noise+weave)
    if name==JEWEL:
        pearl=dots(15*u+v*.7,v*6,noise)
        color=mix(color,[.168,.929,1],smooth(.07,.6,pearl))
    if name=='bowfin':
        color+=(.066*np.sin(132*u-6*v)+.057*noise)[...,None]
    return color

# Extra vertebrae form a chain. Fin joints are parallel children of the
# underlying body bones so the ribbons still follow a flexing peduncle.
COUNT=17
RIBBONS={'bowfin':(13,.296,.808,.078),'oscar':(7,.26,.719,.18)}


def chain_weight(x):
    t=max(0,min(COUNT,(x-.095)/.05))
    j=min(COUNT-1,int(t))
    return {'Wave'+str(j) if j else 'Head':1-t+j,'Wave'+str(j+1):t-j}


def rig(name,joint):
    if name in FLEX:
        for i in range(1,COUNT+1):
            joint('Wave'+str(i),.095+i*.05,parent='Head' if i==1 else 'Wave'+str(i-1))
    if name in RIBBONS:
        count,start,end,height=RIBBONS[name]
        for label in (['Ribbon','Skirt'] if name=='oscar' else ['Ribbon']):
            for i in range(count):
                x=start+(end-start)*i/(count-1)
                joint(label+str(i),x,height if label=='Ribbon' else -height,
                      parent='Back' if x<.64 else 'Peduncle')


def ribbon(name,x,v,upper,base):
    count,start,end,_=RIBBONS[name]
    t=max(0,min(count-1,(count-1)*(x-start)/(end-start)))
    i=min(int(t),count-2)
    label='Ribbon' if upper else 'Skirt'
    k=v**1.32
    return {**{b:w*(1-k) for b,w in base.items()},label+str(i):k*(1-t+i),label+str(i+1):k*(t-i)}


def eel_fringe(fan,path,sections):
    # One continuous web wraps around the tail tip. Shared UVs and the same
    # chain weights as the body keep its two margins attached during reversal.
    def web_point(u,v,r):
        if .45<=u<=.55:
            angle=pi*(u-.45)/.1
            x=.934+(.026+.031*v)*sin(angle)
            y=(.008+.021*v)*cos(angle)
        else:
            upper=u<.45
            start=.297 if upper else .424
            t=(u if upper else 1-u)/.45
            x=start+(.934-start)*t
            edge=abs(sections(path,x)[0 if upper else 1])*.81
            y=(1 if upper else -1)*(edge+(.015+.006*t)*min(1,t*7)*v)
        return (x,y,.0016*r*v),chain_weight(x)
    fan(94,web_point,'sail')


def save_sources(bpy,folder,batches=None):
    # Each scene includes its own rigs, meshes and packed PBR textures.
    # Splitting at a species boundary keeps both archives below 32 MiB.
    import tempfile
    from pathlib import Path
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        names=list(BACKWATER)
        _save_scenes(bpy,folder,Path(tmp),batches or [('backwater',names[:5]),('backwater-fins',names[5:])])


def _save_scenes(bpy,folder,tmp,batches):
    for filename,group in batches:
        source=bpy.data.scenes.new(filename)
        for i,name in enumerate(group):
            collection=bpy.data.collections[name]
            source.collection.children.link(collection)
            rig=next(o for o in collection.objects if o.type=='ARMATURE')
            spacing=.47 if filename=='gars' else .34
            rig.location=(spacing*(2*(i%2)-1) if i!=4 else 0,0,(0 if filename=='gars' else .24)-.24*(i//2))
        bpy.data.libraries.write(str(tmp/(filename+'.blend')),{source},compress=True)
    # Re-save the libraries as ordinary, directly viewable Blender documents.
    for filename in (name+'.blend' for name,_ in batches):
        bpy.ops.wm.open_mainfile(filepath=str(tmp/filename),load_ui=False)
        for area in bpy.context.screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.overlay.show_overlays=False
                space.shading.type='MATERIAL'
                space.region_3d.view_perspective='ORTHO'
                space.region_3d.view_rotation=(.70710678,.70710678,0,0)
                space.region_3d.view_distance=1.42 if filename=='gars.blend' else 1.12
        bpy.context.preferences.filepaths.save_version=0
        bpy.ops.wm.save_as_mainfile(filepath=str(folder/filename),compress=True)


def sucker_disc(face,rgb):
    def throat(u,v):
        a=2*pi*u
        x=.038+.021*v*cos(a)
        y=-.058-.009*v*cos(a)+.002*(1-v*v)
        return (x,y,.018*v*sin(a)),rgb(0x301c14).lerp(rgb(0x76412a),v*v),{'Jaw':1}
    face.grid(64,5,throat)
    def rim(u,v):
        a=2*pi*u
        k=.58+.42*v
        x=.038+.032*k*cos(a)
        y=-.050-.014*cos(a)-.011*sin(pi*v)+.00065*sin(34*a)
        z=.028*k*sin(a)
        return (x,y,z),rgb(0x583725).lerp(rgb(0xd5a974),sin(pi*v)),{'Jaw':1}
    face.grid(64,10,rim)
