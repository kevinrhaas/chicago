#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Import boundary checks: rights, source changes, EXIF crops and immutable town data."""
import json
import copy
import pathlib
import tempfile
import unittest
from unittest.mock import patch

import numpy as np
from PIL import Image
import photo_face_library as P
import photo_reference_fit as R


class ImportBoundaries(unittest.TestCase):
    def test_photo_eyelids_continue_neighbouring_skin_gradient(self):
        H,W=100,180;points=np.zeros((478,2))
        yy=np.arange(H)[:,None,None]
        skin=np.broadcast_to(np.array([.6,.4,.3])[None,None,:]+yy*np.array([.002,.0015,.0012]),(H,W,3)).copy()
        photo=skin.copy()
        for (rim,_,_),cx in zip(P.B.EYE_RIMS,(55,125)):
            angle=np.linspace(0,2*np.pi,len(rim),endpoint=False)
            points[list(rim)]=np.stack([cx+15*np.cos(angle),50+8*np.sin(angle)],axis=1)
            mask=Image.new('1',(W,H));P.ImageDraw.Draw(mask).polygon([tuple(points[i])for i in rim],fill=1)
            photo[np.asarray(mask)]=[.05,.15,.5]
        before=photo.copy();clean=P.B.skin_around_eyes(photo,points,pad_px=6)
        # The boundary samples sit two rows outside the fill. Their maximum
        # offset on this linear fixture is 2*.002; a flat fill loses the gradient.
        np.testing.assert_allclose(clean,skin,atol=.004000001,rtol=0,
                                   err_msg='Eye pixels must be replaced by the existing skin gradient, not one pale lid colour')
        np.testing.assert_array_equal(photo,before,'The source photograph remains untouched')

    def test_stirling_lace_boundaries_keep_the_observed_face(self):
        for person in ('pa1904_stirling_william_r_c1900_dorothy_sterling',
                       'pa1904_stirling_william_r_c1900_alice_m_sterling'):
            rec=json.loads((P.B.SKINS/(person+'.json')).read_text());self.assertIs(rec.get('lid_skin'),True,'Moving eyelids must contain skin rather than another photographic eye');rec['line_up']=False
            sheet=np.asarray(Image.open(P.ROOT/rec['sheet']['scan']).convert('RGB'),np.float32)/255
            head=P.B.fitted_head(person)
            views,*_=P.B.read_views(rec,sheet,head)
            self.assertEqual(len(views),6)
            for view in views:
                if view['pts'] is None:continue
                for i in (4,13,14,168):
                    x,y=np.rint(view['pts'][i]).astype(int)
                    # A profile-tip landmark may sit two pixels outside the
                    # photographed silhouette; this checks clothing exclusion,
                    # rather than asserting exact detector coordinates.
                    self.assertTrue(view['head'][y-2:y+3,x-2:x+3].any(),
                                    f'{person} {view["name"]}: lace detection removed facial landmark {i}')
            # The actual upper-lid texels must match neighbouring photographed
            # skin. The rejected bake put dark iris/lash pixels on these same
            # moving vertices, producing a second eye above each real globe.
            tex=np.asarray(Image.open(P.ROOT/rec['texture']['file']).convert('RGB'),float)/255
            cleaned={view['name']:P.B.skin_around_eyes(view['img'],view['pts'],P.B.EYE_SHUT_PX)
                     for view in views if view['pts'] is not None};rect=P.B.RECTS[0]
            u0,v0,u1,v1=rect['uv'];x0,y0,x1,y1=rect['px']
            for i in (158,159,160,385,386,387):
                side='left' if head['X'][head['mp'][i],0]>0 else 'right'
                # The bake combines the front and visible-side photographs.
                # Their gradients differ slightly under the brow; the result
                # must stay within that skin palette, rather than one flat tint.
                palette=np.array([P.B.sample(cleaned[view['name']],view['pts'][[i]])[0]
                                  for view in views if view['pts'] is not None
                                  and (view['name']=='front' or view['side']==side)])
                u,v=head['uv'][head['mp'][i]]
                x=round(x0+(u-u0)/(u1-u0)*(x1-x0));y=round(y0+(v-v0)/(v1-v0)*(y1-y0))
                self.assertTrue(((tex[y,x]>=palette.min(0)-15/255)&(tex[y,x]<=palette.max(0)+15/255)).all(),
                                f'{person}: upper lid {i} left its photographed skin gradient')

    def test_pale_studio_ground_does_not_become_a_rectangular_head(self):
        H,W=180,160
        ground=np.broadcast_to(np.linspace(.85,.94,W)[None,:,None],(H,W,3)).copy()
        yy,xx=np.mgrid[:H,:W];head=((xx-80)/36)**2+((yy-85)/60)**2<1
        ground[head]=[.7,.48,.35];ground[65:70,65:70]=.9
        mask=P.B.figure_mask(ground,True)
        self.assertTrue(mask[65:70,65:70].all(),'interior openings stay inside the head')
        self.assertFalse(mask[:,:8].any());self.assertFalse(mask[:,-8:].any())
        self.assertLess(np.count_nonzero(mask^head),20)

    def test_profile_registration_uses_fitted_pose_and_ignores_hidden_cheek(self):
        rng=np.random.default_rng(3848)
        X=rng.uniform([-.07,-.1,-.04],[.07,.1,.08],(80,3))
        pose={'yaw_deg':-88.,'pitch_deg':2.,'nod_deg':-4.}
        head={'X':X,'mp':dict(enumerate(range(len(X)))),'side_pose':pose}
        for turn,roll in ((-88.,-4.),(88.,4.)):
            expected=np.r_[np.radians([turn,2,roll]),1800.,250.,230.]
            pts=P.B.project(X,expected,np.zeros(3))[0]
            hidden=X[:,0]*(1 if turn<0 else -1)<=-.003
            pts[hidden]+=1000
            cam,miss,fit=P.B.fitted_profile_camera(head,pts,turn,np.zeros(3))
            np.testing.assert_allclose(cam,expected,atol=1e-6)
            self.assertLess(miss,1e-6)
            self.assertFalse(hidden[fit['rows']].any())

    def test_patterned_collar_boundary_belongs_to_its_own_sheet_panel(self):
        self.assertEqual(P.B.clothing_cut_row({'crop_px':[8,34,504,504],'clothing_below_px':452}),418)
        self.assertEqual(P.B.clothing_cut_row({'crop_px':[8,546,504,1016],'clothing_below_px':950}),404)
        self.assertIsNone(P.B.clothing_cut_row({'crop_px':[0,0,500,500]}))
        with self.assertRaises(ValueError):P.B.clothing_cut_row({'crop_px':[0,100,500,600],'clothing_below_px':50})

    def test_upright_reference_pose_does_not_tilt_to_hide_a_bad_head_fit(self):
        camera=np.array([.8,.1,.3,1,0,0])
        np.testing.assert_allclose(P.F.profile_camera_prior(camera,1,.1),[-2,1])
        np.testing.assert_allclose(P.F.profile_camera_prior(camera,1,.1,.05),[-2,1,6])
        self.assertEqual(P.F.profile_camera_prior(np.array([1,0,0,1,0,0]),1,.1,.05),[0,0,0])
        with self.assertRaises(ValueError):P.F.profile_camera_prior(camera,1,.1,0)

    def test_six_view_turns_keep_three_quarter_coverage_and_existing_profiles(self):
        self.assertEqual(P.B.view_turn_deg({'name':'left45','turn_deg':-45},88),-45)
        self.assertEqual(P.B.view_turn_deg({'name':'right45','turn_deg':45},88),45)
        self.assertEqual(P.B.view_turn_deg({'name':'left','turn_deg':-85},88),-88)
        self.assertEqual(P.B.view_turn_deg({'name':'right','turn_deg':85},88),88)
        self.assertEqual(P.B.view_turn_deg({'name':'left','turn_deg':-85},0),-85)

    def test_reconstructed_native_lips_do_not_restore_saturated_pink(self):
        rgb=np.array([[[.5,.22,.10],[.5,.085,.07]]]);before=rgb.copy();result=P.body_lip_albedo(rgb)
        np.testing.assert_array_equal(result[0,0],rgb[0,0],'skin keeps its existing hue')
        self.assertGreater(result[0,1,1]/result[0,1,0],rgb[0,1,1]/rgb[0,1,0]*1.5)
        np.testing.assert_allclose(result@np.array([.3,.59,.11]),rgb@np.array([.3,.59,.11]),atol=1e-12)
        np.testing.assert_array_equal(rgb,before)

    def test_reviewed_dark_hair_does_not_turn_into_translucent_scan_stains(self):
        outline=np.zeros((60,80),bool);outline[15:45,10:70]=True
        detail=np.broadcast_to(np.linspace(.1,3,80),(60,80)).copy()
        dark=P.reviewed_hair_coverage(outline,detail,[.15,.12,.095],.65)
        np.testing.assert_allclose(dark[20:40,15:65],1,atol=1e-10)
        np.testing.assert_array_equal(dark[:5],0)
        self.assertTrue(((dark>0)&(dark<1)).any(),'only the silhouette edge is softened')
        grey=P.reviewed_hair_coverage(outline,detail,[.44,.41,.36],.65)
        self.assertLess(grey[30,20],grey[30,60],'pale fibres keep their observed coverage')

    def test_balanced_hair_uses_one_smooth_silhouette_with_bounded_variation(self):
        yy,xx=np.indices((100,160));outline=((xx-80)/48)**2+((yy-48)/11)**2<1
        outline|=(xx>36)&(xx<73)&(yy>45)&(yy<68)  # reported bulging half
        before=outline.copy();mouth=np.array([[50,50],[110,50]])
        fixed=P.balanced_hair_mask(outline,mouth,guide='right')
        mirror=fixed[:,::-1]  # centre is x=80, compare exact reflected coordinates below
        mirror=np.roll(mirror,1,axis=1)
        self.assertLess(np.mean(np.abs(fixed-mirror)),.002,'coarse outline must be balanced, not doubled')
        self.assertLess(fixed[64,55],.01,'the unpreferred bulge must disappear')
        self.assertGreater(fixed[47,55],.9,'existing moustache width/style survives')
        self.assertTrue(((fixed>.01)&(fixed<.99)).any(),'the silhouette has an antialiased edge')
        self.assertGreater(np.max(np.abs(fixed-mirror)),0,'natural variation is retained')
        np.testing.assert_array_equal(outline,before,'source mask stays immutable')
        np.testing.assert_array_equal(P.balanced_hair_mask(np.zeros_like(outline),mouth),0)

    def test_moustache_leaves_the_lower_lip_clear_without_erasing_its_upper_volume(self):
        recipe=json.loads((P.ROOT/'data/humans/variation/historical_photo_faces.json').read_text())
        for key in ['pa1904_mckinlock_george_a','pa1904_glessner_john_j_c1900_charles_nelson']:
            e=next(e for e in recipe['faces']if e['id']==key)
            im=P.read_photo(P.ROOT/e['photo'],e.get('crop_px'));points=np.asarray(e['landmarks'])
            mask=P.facial_hair_lip_mask(points,im.size,'moustache')
            def sample(i):
                x,y=np.rint(points[i]).astype(int);return mask[y,x]
            self.assertLess(sample(0),.1,'the upper lip can retain the photographed moustache')
            self.assertGreater(sample(14),.5,'the mouth opening stays free of painted hair')
            self.assertGreater(sample(17),.5,'the lower lip stays clear')

    def test_facial_roots_exclude_translucent_skin_transition(self):
        coverage=np.zeros((48,48));coverage[8:40,6:42]=.4;coverage[14:34,14:34]=.9
        before=coverage.copy();roots=np.unpackbits(P.facial_hair_root_bits(coverage)).reshape(48,48)
        self.assertFalse(roots[coverage<.6].any(),'skin/hair blend pixels must not sprout stray strands')
        self.assertTrue(roots[14:34,14:34].all(),'opaque hair retains roots')
        self.assertEqual(int(roots.sum()),400)
        self.assertEqual(len(P.facial_hair_root_bits(coverage)),288,'CPU field retains its fixed byte budget')
        np.testing.assert_array_equal(coverage,before,'generating roots never edits the photographic undercoat')

    def test_balanced_hair_tracks_the_mouth_axis_instead_of_the_image_centre(self):
        from scipy.ndimage import rotate
        yy,xx=np.indices((140,140));outline=((xx-70)/37)**2+((yy-70)/8)**2<1
        outline|=(xx<60)&(xx>38)&(yy>68)&(yy<86)
        angle=.31;axis=np.array([np.cos(angle),np.sin(angle)])
        mouth=np.array([70-axis*23,70+axis*23])
        tilted=rotate(outline.astype(float),-angle*180/np.pi,reshape=False,order=1)
        fixed=P.balanced_hair_mask(tilted,mouth)
        self.assertTrue(np.isfinite(fixed).all());self.assertGreater(fixed.sum(),600)
        yy,xx=np.indices((100,140));signal=.4*(1+.14*np.sin(xx*1.7+np.sin(yy*.13)))
        first=P.facial_hair_detail(signal,60)
        np.testing.assert_allclose(first,P.facial_hair_detail(signal*1.7,60),atol=1e-12)
        shade=1+xx*.002
        np.testing.assert_allclose(first[8:-8,8:-8],P.facial_hair_detail(signal*shade,60)[8:-8,8:-8],atol=.002)
        self.assertGreater(np.std(first),.05,'source fibres remain visible')
        self.assertTrue(((first>=.4)&(first<=1.6)).all(),'source detail cannot import unbounded scan contrast')

    def test_archive_hair_palette_survives_skin_calibration_without_scan_shadows(self):
        photo=np.full((30,30,3),3,dtype=np.uint8);before=photo.copy()
        body=np.broadcast_to(np.array([160,116,91],dtype=np.uint8),photo.shape).copy()
        skin=np.ones((30,30));hair=np.zeros((30,30));hair[10:20,8:22]=1
        detail=np.full((30,30),.03);detail[:,15:]=5
        for colour in ([.44,.41,.36],[.08,.05,.03]):
            for gain in ([2,1.4,.8],[1.4,.9,.6]):
                result=P.archive_hair_albedo(photo,body,skin,hair,detail,colour,gain)
                np.testing.assert_array_equal(result[hair==0],body[hair==0])
                actual=P.L.linear(result[hair==1])*gain
                self.assertTrue((actual>=np.array(colour)*.77).all(),'paper shadows cannot turn grey hair black')
                self.assertTrue((actual<=np.array(colour)*1.25).all())
                np.testing.assert_allclose(np.mean(actual,axis=0),colour,rtol=.04,atol=.002)
        np.testing.assert_array_equal(photo,before)

    def test_monochrome_lips_keep_body_palette_and_bounded_photo_detail(self):
        mask=np.zeros((30,30));mask[10:20,5:25]=1
        photo=np.full((30,30,3),5,dtype=np.uint8);photo[:,15:]=230
        body=np.broadcast_to(np.array([170,107,96],dtype=np.uint8),photo.shape).copy()
        before=photo.copy();result=P.monochrome_lip_albedo(photo,body,mask,[.4,.3,.2])
        np.testing.assert_array_equal(result[mask==0],photo[mask==0])
        ratio=P.L.linear(result[mask==1])/P.L.linear(body[mask==1])
        self.assertGreater(ratio.min(),.78);self.assertLess(ratio.max(),1.12)
        self.assertLess(np.ptp(ratio,axis=1).max(),.025,'lip pigment keeps the body palette')
        self.assertGreater(np.ptp(result[mask==1,0]),10,'source luminance detail remains bounded, not erased')
        np.testing.assert_array_equal(photo,before)

    def test_unobserved_photo_pixels_cannot_leak_into_skin_blend(self):
        rng=np.random.default_rng(3839);shape=(160,160,3)
        covered=np.zeros(shape[:2],bool);covered[30:130,30:130]=True
        for tone in ([180,139,114],[87,58,42]):
            skin=np.broadcast_to(np.array(tone,dtype=np.uint8),shape).copy()
            photo=skin.copy();photo[covered]=np.clip(photo[covered].astype(int)+20,0,255)
            other=photo.copy();other[~covered]=rng.integers(0,256,(np.count_nonzero(~covered),3),dtype=np.uint8)
            np.testing.assert_array_equal(P.blend_face_photo(photo,skin,covered),P.blend_face_photo(other,skin,covered))
            np.testing.assert_array_equal(P.blend_face_photo(photo,skin,covered)[~covered],skin[~covered],'unpictured skin is exactly the calibrated body skin')

    def test_texture_landmark_correction_cannot_change_the_head_fit_points(self):
        points=[[20.,30.] for _ in range(478)];before=copy.deepcopy(points)
        corrected=P.texture_landmarks(points,{'landmark_overrides':{'70':[24.,42.]}},(100,100))
        self.assertEqual(corrected[70],[24.,42.]);self.assertEqual(points,before)
        for overrides in ({'478':[1,2]},{'70':[-1,2]},{'70':[1,100]},{'70':[1,float('nan')]},{'oops':[1,2]}):
            with self.assertRaises(ValueError):P.texture_landmarks(points,{'landmark_overrides':overrides},(100,100))

    def test_concealed_mouth_texture_registration_cannot_fold_across_the_chin(self):
        key='pa1904_keith_elbridge_g'
        recipe=json.loads((P.ROOT/'data/humans/variation/historical_photo_faces.json').read_text())
        original=next(e for e in recipe['faces'] if e['id']==key)['landmarks']
        before=copy.deepcopy(original)
        controls=json.loads((P.ROOT/'data/humans/variation/person_photo_references.json').read_text())['archive_texture_controls'][key]
        with Image.open(P.ROOT/'assets/authored/humans/historical_photo_faces'/f'{key}.png') as image:
            size=image.size
        moved=np.asarray(P.texture_landmarks(original,controls,size))
        order=np.argsort(np.asarray(original)[:,1])
        self.assertTrue((np.diff(moved[order,1])>=0).all(),'lip-only relocation crosses chin marks and samples the moustache twice')
        np.testing.assert_array_equal(moved[[2,152]],np.asarray(original)[[2,152]],'observed nose and chin remain fixed')
        self.assertGreater(moved[13,1]-original[13][1],39,'the hidden mouth is seated beneath the hair')
        self.assertEqual(original,before,'texture registration never edits canonical head-fit marks')

    def test_archive_lighting_and_grain_are_not_skin_complexion(self):
        entry=next(e for e in json.loads(P.PILOT.read_text())['faces'] if e['id']=='ref_european_01_10')
        points=np.array(entry['landmarks']);yy,xx=np.indices((313,313));rng=np.random.default_rng(3839)
        light=np.exp((xx-156)*.012)*rng.uniform(.75,1.25,(313,313))
        photo=Image.fromarray(P.L.srgb8(np.array([.32,.24,.19])*light[...,None]));before=np.array(photo)
        result=P.L.linear(np.array(P.archive_skin_albedo(photo,points)))
        distance,_,_,margin,_,_=P.skin_support(P.L.linear(before),points,colour_limits=False)
        skin=(distance>margin*2)&(yy>points[468,1])&(yy<points[2,1])
        self.assertGreater(skin.sum(),100)
        self.assertLess(result[skin,0].std()/result[skin,0].mean(),(P.L.linear(before)[skin,0].std()/P.L.linear(before)[skin,0].mean())*.5)
        np.testing.assert_allclose(np.median(result[skin,1]/result[skin,0]),.24/.32,rtol=.03)
        np.testing.assert_array_equal(np.array(photo),before)

    def test_archive_cleanup_preserves_photographed_moustache(self):
        entry=next(e for e in json.loads(P.PILOT.read_text())['faces'] if e['id']=='ref_european_01_10')
        points=np.asarray(entry['landmarks']);rgb=np.broadcast_to([.4,.27,.18],(313,313,3)).copy()
        eye=np.linalg.norm(points[468]-points[473]);x=round(points[61,0]);y=round(points[2,1]-eye*.04)
        shadow=round(points[291,0]+eye*.1)
        rgb[y-2:y+3,shadow-2:shadow+3]*=.7
        rgb[y-2:y+3,x-2:x+3]=.01;im=Image.fromarray(P.L.srgb8(rgb));before=np.array(im)
        kept=np.array(P.restore_archive_skin(im,points,.2,['moustache']))
        np.testing.assert_array_equal(kept[y-2:y+3,x-2:x+3],before[y-2:y+3,x-2:x+3])
        cleaned=np.array(P.restore_archive_skin(im,points,.2))
        self.assertGreater(cleaned[y,x,0],kept[y,x,0])
        self.assertGreater(kept[y,shadow,0],before[y,shadow,0]+5,'surrounding scan shadow cannot survive as a rectangular moustache box')

    def test_monochrome_scan_exposure_is_not_eye_white_albedo(self):
        import historical_photo_shape as H
        entry={'sex':'female','historical':{'monochrome':True,'stand_in':{'label':'STAND-IN'},
                            'before_hair_rgb':[.08,.05,.03],'limits':[]}}
        corrected=[]
        for exposure in (.03,.85):
            face={'eyes':{'sclera_linear':[exposure]*3,'iris_linear':[.05]*3,'lid_rest':.1},
                  'hair_projection':{},'limits':[]}
            before=copy.deepcopy(entry)
            with patch.object(P,'native_iris_tone',return_value=np.array([.05,.04,.03])):
                H.appearance(face,entry,{'base_body':P.BASE['female']})
            corrected.append(face['eyes']['sclera_linear'])
            self.assertTrue(all(.4<=v<=.55 for v in corrected[-1]))
            self.assertGreater(corrected[-1][0],corrected[-1][2])
            self.assertEqual(entry,before)
        self.assertEqual(*corrected,'paper exposure must not darken or bleach the relit eye')

    def test_archive_skin_restoration_preserves_features_and_source(self):
        entry=next(e for e in json.loads(P.PILOT.read_text())['faces'] if e['id']=='ref_european_01_10')
        points=np.asarray(entry['landmarks']);rng=np.random.default_rng(3762)
        tone=np.array([.4,.27,.18]);noise=rng.uniform(.65,1.35,(313,313,1))
        photo=Image.fromarray(P.L.srgb8(tone*noise));before=np.asarray(photo).copy()
        after=np.asarray(P.restore_archive_skin(photo,points,.2))
        x,y=np.int64(points[50]);region=np.s_[y-4:y+5,x-4:x+5]
        self.assertLess(after[region][:,:,0].std(),before[region][:,:,0].std()*.5)
        self.assertLess(abs(float(after[region][:,:,0].mean()-before[region][:,:,0].mean())),10)
        for i in (70,300,33,263,0,17):
            x,y=np.int64(points[i]);np.testing.assert_array_equal(after[y,x],before[y,x])
        np.testing.assert_array_equal(np.asarray(photo),before)
        self.assertIs(P.restore_archive_skin(photo,points,1),photo)
        for value in (-.1,1.1,True,float('nan'),'smooth'):
            with self.assertRaises(ValueError):P.restore_archive_skin(photo,points,value)

    def test_nasal_scan_shadows_cannot_be_preserved_as_extra_dark_nostrils(self):
        entry=next(e for e in json.loads(P.PILOT.read_text())['faces'] if e['id']=='ref_european_01_10')
        points=np.asarray(entry['landmarks']);held=points.copy();tone=np.array([.4,.27,.18])
        rgb=np.broadcast_to(tone,(313,313,3)).copy()
        for i in (98,327,2):
            x,y=np.int64(points[i]);rgb[y-2:y+3,x-2:x+3]=tone*.025
        photo=Image.fromarray(P.L.srgb8(rgb));before=np.asarray(photo).copy()
        after=P.L.linear(np.asarray(P.restore_archive_skin(photo,points,.1)))
        for i in (98,327,2):
            x,y=np.int64(points[i]);self.assertGreater(after[y,x,0],tone[0]*.85,'cast shadows must not survive as black landmark dots')
        np.testing.assert_array_equal(points,held,'the fitted anatomical landmarks stay fixed')
        np.testing.assert_array_equal(np.asarray(photo),before,'the reference photograph stays intact')

    def test_lip_registration_tightens_painted_bounds_without_moving_other_features(self):
        target=np.array([[.90,.5],[.94,.5],[.92,.46],[.92,.54],[.84,.5]])
        members=[[0],[17],[61],[291],[4]];before=target.copy()
        out=P.mouth_uv_registration(target,members,{'lip_height_scale':.7,'lip_width_scale':.95})
        self.assertAlmostEqual(np.linalg.norm(out[1]-out[0]),.028)
        self.assertAlmostEqual(np.linalg.norm(out[3]-out[2]),.076)
        np.testing.assert_array_equal(out[4],before[4],'nose registration stays fixed')
        np.testing.assert_array_equal(target,before,'the calibrated UV source stays immutable')
        self.assertIs(P.mouth_uv_registration(target,members,None),target)
        self.assertIs(P.mouth_uv_registration(target,members,{'lip_height_scale':1}),target)
        for value in [True,.49,1.21,float('nan'),'small']:
            with self.assertRaises(ValueError):P.mouth_uv_registration(target,members,{'lip_height_scale':value})

    def test_native_skin_continuation_retains_this_faces_hue_with_bounded_value(self):
        rgb=np.array([[[.8,.32,.1],[.02,.01,.008],[.4,.25,.2]]]);before=rgb.copy()
        for tone in [[.43,.25,.20],[.12,.065,.035]]:
            out=P.coherent_body_albedo(rgb,tone)
            ratio=out/np.asarray(tone)
            np.testing.assert_allclose(ratio[:,:,0],ratio[:,:,1],atol=1e-12)
            np.testing.assert_allclose(ratio[:,:,1],ratio[:,:,2],atol=1e-12)
            self.assertGreaterEqual(float(ratio.min()),.85)
            self.assertLessEqual(float(ratio.max()),1.15)
            np.testing.assert_allclose(P.coherent_body_albedo(np.array(tone)[None,None,:],tone),np.array(tone)[None,None,:],atol=1e-12)
        np.testing.assert_array_equal(rgb,before,'body-map calibration never overwrites its source')

    def test_fictional_adult_mottling_softens_without_repainting_features_or_complexion(self):
        entry=next(e for e in json.loads(P.PILOT.read_text())['faces'] if e['id']=='ref_european_02_03')
        points=np.asarray(entry['landmarks']);rng=np.random.default_rng(3881)
        for tone in ([.5,.3,.2],[.13,.07,.04]):
            rgb=np.broadcast_to(tone,(314,313,3)).copy()
            rgb*=rng.uniform(.6,1.4,(314,313,1))
            for i in [0,70,107,133,300,336,362,4,98,327]:
                x,y=np.int64(points[i]);rgb[y-1:y+2,x-1:x+2]=np.asarray(tone)*.15
            photo=Image.fromarray(P.L.srgb8(rgb));before=np.asarray(photo).copy()
            result,strength=P.soften_fictional_adult_skin(photo,points)
            after=P.L.linear(np.asarray(result));original=P.L.linear(before)
            _,domain,_,_,_,_=P.skin_support(original,points)
            core=P.distance_transform_edt(domain)>4
            self.assertEqual(strength,.65)
            self.assertTrue((after[core].std(0)<original[core].std(0)*.60).all(),
                            'coarse skin noise should be moderated at the existing tile scale')
            np.testing.assert_allclose(np.median(after[core],axis=0),np.median(original[core],axis=0),rtol=.06,atol=.003,
                                       err_msg='smoothing must keep this face\'s complexion, including darker skin')
            for i in [0,70,107,133,300,336,362,4,98,327]:
                x,y=np.int64(points[i]);np.testing.assert_array_equal(np.asarray(result)[y-1:y+2,x-1:x+2],before[y-1:y+2,x-1:x+2])
            np.testing.assert_array_equal(np.asarray(photo),before,'the original source stays immutable')

    def test_fictional_adult_skin_calibration_preserves_reviewed_facial_hair(self):
        entry=next(e for e in json.loads(P.PILOT.read_text())['faces'] if e['id']=='ref_european_02_02')
        points=np.asarray(entry['landmarks']);controls=entry['texture_controls']
        yy,xx=np.indices((314,313));rgb=np.broadcast_to([.4,.24,.16],(314,313,3)).copy()
        rgb*=(1+.25*np.sin(xx*.7)*np.cos(yy*.6))[...,None]
        mask=Image.new('L',(313,314));P.ImageDraw.Draw(mask).polygon([tuple(p)for p in controls['facial_hair_polygon']],fill=255)
        hair=np.asarray(mask)>0;rgb[hair]=[.24,.23,.22]
        photo=Image.fromarray(P.L.srgb8(rgb));before=np.asarray(photo).copy()
        result,_=P.soften_fictional_adult_skin(photo,points,controls)
        np.testing.assert_array_equal(np.asarray(result)[hair],before[hair],
                                      'skin calibration must not blur or recolour the groomed moustache')
        self.assertIs(P.soften_fictional_adult_skin(photo,points,strength=0)[0],photo)
        for value in [-.1,1.1,True,float('nan'),'smooth']:
            with self.assertRaises(ValueError):P.soften_fictional_adult_skin(photo,points,strength=value)

    def test_fictional_child_pigment_softens_without_repainting_features(self):
        entry=next(e for e in json.loads(P.PILOT.read_text())['faces'] if e['id']=='ref_european_01_10')
        points=np.asarray(entry['landmarks'])
        for tone in ([.5,.3,.2],[.13,.07,.04]):
            rgb=np.broadcast_to(tone,(313,313,3)).copy()
            x,y=np.int64(points[50]);rgb[y-1:y+2,x-1:x+2]=np.array(tone)*.3
            features=[]
            for i in [0,70,107,133,300,336,362]:
                a,b=np.int64(points[i]);rgb[b-1:b+2,a-1:a+2]=np.array(tone)*.1;features.append((a,b))
            photo=Image.fromarray(P.L.srgb8(rgb));before=np.asarray(photo).copy()
            result,strength=P.soften_fictional_child_skin(photo,points,8);after=P.L.linear(np.asarray(result))
            self.assertEqual(strength,.7)
            self.assertGreater(after[y,x,0],tone[0]*.65,'dense pigment remains subtle rather than reading as dirt')
            for a,b in features:
                np.testing.assert_array_equal(np.asarray(result)[b-1:b+2,a-1:a+2],before[b-1:b+2,a-1:a+2])
            np.testing.assert_array_equal(np.asarray(photo),before)

    def test_unpictured_skin_cannot_carry_eyes_hair_or_background(self):
        entry=next(e for e in json.loads(P.PILOT.read_text())['faces'] if e['id']=='ref_european_01_10')
        points=np.asarray(entry['landmarks']);tone=np.array([.5,.3,.2])
        rgb=np.broadcast_to(tone,(313,313,3)).copy()
        distance,_,_,_,_,_=P.skin_support(rgb,points)
        rgb[distance==0]=.95  # bright source background, not forehead skin
        for i in [70,300,0]:
            x,y=np.int64(points[i]);rgb[y-1:y+2,x-2:x+3]=.003  # brows/lips
        before=rgb.copy();field=P.reference_skin_field(rgb,points)
        np.testing.assert_allclose(field,np.broadcast_to(tone,field.shape),atol=1e-6)
        np.testing.assert_array_equal(rgb,before,'continuation never edits the source')

    def test_face_edge_hair_is_not_stretched_over_the_cheek(self):
        # Use the real UV portrait's landmarks, but known flat skin and a dark
        # edge curl. Check both relative contrasts, without choosing a skin hue.
        entry=next(e for e in json.loads(P.PILOT.read_text())['faces'] if e['id']=='ref_european_01_10')
        points=np.asarray(entry['landmarks']);size=(313,313)
        for tone in ([.5,.3,.2],[.13,.07,.04]):
            rgb=np.broadcast_to(tone,(*size,3)).copy()
            distance,_,eye,margin,_,_=P.skin_support(rgb,points)
            yy,xx=np.indices(size)
            curl=(distance>0)&(distance<margin*.9)&(yy>points[33,1])&(yy<points[61,1])
            rgb[curl]=np.array(tone)*.05
            # Actual features safely inside the outline are retained.
            x,y=np.int64(points[0]);rgb[y-1:y+2,x-2:x+3]=np.array(tone)*.3
            photo=Image.fromarray(P.L.srgb8(rgb));before=np.asarray(photo).copy()
            after=np.asarray(P.photo_skin_edges(photo,points))
            self.assertTrue(curl.any())
            self.assertGreater(P.L.linear(after[curl]).mean(),np.mean(tone)*.8,'edge hair becomes the same reference skin')
            np.testing.assert_array_equal(after[y-1:y+2,x-2:x+3],before[y-1:y+2,x-2:x+3])
            np.testing.assert_array_equal(np.asarray(photo),before,'the source photograph is immutable')

    def test_photo_forehead_does_not_paint_bangs_on_the_skin(self):
        # Same relative hair/skin contrast on light and dark skin. The cleanup
        # takes its replacement from the person's own skin, not a fixed colour.
        for skin in ([.5,.3,.2],[.13,.07,.04]):
            rgb=np.full((100,100,3),skin,dtype=float)
            points=[[50,75]for _ in range(478)]
            boundary=(10,338,297,332,284,251,389,300,293,334,296,336,
                      107,66,105,63,70,162,21,54,103,67,109)
            corners=[[15,10],[85,10],[85,55],[15,55]]
            for k,i in enumerate(boundary):points[i]=corners[min(3,k*4//len(boundary))]
            rgb[20:48,45:49]=np.array(skin)*.08  # a fringe down the forehead
            rgb[62:65,25:40]=.005               # eyebrow below the forehead
            rgb[30,25]=np.array(skin)*.2        # an isolated natural freckle
            before=rgb.copy();after=P.clean_reference_forehead(rgb,points)
            self.assertTrue(np.array_equal(rgb,before),'input/source pixels are immutable')
            np.testing.assert_allclose(after[28:40,46],np.tile(skin,(12,1)),atol=.01)
            np.testing.assert_array_equal(after[62:65,25:40],before[62:65,25:40])
            np.testing.assert_array_equal(after[30,25],before[30,25])

    def test_blue_reference_iris_is_not_limited_to_the_stock_brown_channels(self):
        image=np.full((110,170,3),[195,191,187],dtype=np.uint8)
        points=[[85,55]for _ in range(478)]
        for outer,inner,upper,lower,centre,cx in [(33,133,159,145,468,55),(263,362,386,374,473,115)]:
            points[outer]=[cx-15,55];points[inner]=[cx+15,55]
            points[upper]=[cx,51];points[lower]=[cx,59];points[centre]=[cx,55]
            image[49:62,cx-6:cx+7]=[90,130,165]
        for start,cx in [(469,55),(474,115)]:
            for i,xy in enumerate([(cx-6,55),(cx,49),(cx+6,55),(cx,61)]):points[start+i]=list(xy)
        with patch.object(P,'measured_lid_rest',return_value=None):
            eyes=P.eye_appearance(Image.fromarray(image),points,'female',{'camera':{'px_per_m':1000}},{'base_body':P.BASE['female']})
        native=P.native_iris_tone('female')
        np.testing.assert_allclose(native*np.array(eyes['iris_gain']),eyes['iris_linear'],rtol=1e-12)
        self.assertGreater(eyes['iris_gain'][2],20,'the low-blue stock texture needs a larger gain to reproduce a blue iris')

    def test_reference_albedo_reduces_studio_shading_without_recolouring_skin(self):
        size=128;points=[[64,64]for _ in range(478)];points[468]=[44,60];points[473]=[84,60]
        for i,x in zip((50,101,118,205,280,330,347,425),(35,45,52,60,68,76,84,94)):points[i]=[x,80]
        flat=Image.new('RGB',(size,size),(145,113,95))
        self.assertTrue(np.array_equal(np.asarray(P.reference_albedo(flat,points)),np.asarray(flat)))
        y,x=np.indices((size,size));light=np.exp((x-64)*.009)*(1+np.where((x+y)%2,.03,-.03))
        rgb=np.array([.4,.25,.17])*light[...,None];photo=Image.fromarray(P.L.srgb8(rgb))
        before=P.L.linear(np.asarray(photo));after=P.L.linear(np.asarray(P.reference_albedo(photo,points)))
        a=P.gaussian_filter(before[:,:,0],5);b=P.gaussian_filter(after[:,:,0],5)
        self.assertLess(b[:,16:-16].std(),a[:,16:-16].std()*.65,'broad lighting is reduced before relighting')
        np.testing.assert_allclose(after[16:-16,16:-16,1]/after[16:-16,16:-16,0],before[16:-16,16:-16,1]/before[16:-16,16:-16,0],rtol=.025)
        fine_a=(before[:,:,0]/a)[16:-16,16:-16].std();fine_b=(after[:,:,0]/b)[16:-16,16:-16].std()
        self.assertGreater(fine_b,fine_a*.9,'fine photographic detail remains')

    def test_reference_solver_derivative_matches_finite_differences(self):
        from scipy.optimize._numdiff import approx_derivative
        rng=np.random.default_rng(3762)
        base=rng.normal(size=(12,3))*.05+[0,1.5,.1]
        pos=rng.normal(size=(3,12,3))*.008
        neg=rng.normal(size=(3,12,3))*.008
        observed=rng.normal(size=(12,2))*30+150
        sigma=np.linspace(2,5,12);centre=np.array([.1,-.2,.05]);spreads=np.array([.2,.3,.4])
        residual,jacobian,state=R.objective(base,pos,neg,observed,sigma,centre,spreads)
        p=np.array([.12,-.18,.07,900,155,144,.25,-.3,.2])
        np.testing.assert_allclose(jacobian(p),approx_derivative(residual,p),rtol=2e-6,atol=1e-7)
        rotation,_=R.rotation(*p[:3])
        np.testing.assert_allclose(rotation,P.F.rot(*p[:3]),atol=1e-15)
        delta=np.einsum('a,aij->ij',p[6:],np.where((p[6:]>=0)[:,None,None],pos,-neg))
        X=(base+delta-base.mean(0))@P.F.rot(*p[:3]).T
        pixels=np.column_stack((p[4]+p[3]*X[:,0],p[5]-p[3]*X[:,1]))
        np.testing.assert_allclose(residual(p),np.r_[((pixels-observed)/sigma[:,None]).ravel(),(p[6:]-centre)/spreads])

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = pathlib.Path(self.tmp.name)
        (self.root/'data/sources').mkdir(parents=True)
        self.source = self.root/'data/sources/test.json'
        self.source.write_text(json.dumps({'rights_status':'cleared','asset_use':'texture','url':'https://example.org/portrait'}))

    def tearDown(self):
        self.tmp.cleanup()

    def entry(self):
        return {'id':'sample','sex':'male','age':40,'source':'test','photo':'portrait.jpg','photo_sha256':'wrong'}

    def test_missing_or_uncleared_source(self):
        with patch.object(P,'ROOT',self.root):
            with self.assertRaises(FileNotFoundError): P.source_record('missing')
            for change in ({'rights_status':'check_required'},{'asset_use':'geometry'},{'url':'file:///unknown'}):
                rec=json.loads(self.source.read_text());rec.update(change);self.source.write_text(json.dumps(rec))
                with self.assertRaises(ValueError): P.source_record('test')
            with self.assertRaises(ValueError): P.source_record('../outside')

    def test_source_replacement_fails_before_output(self):
        Image.new('RGB',(200,200)).save(self.root/'portrait.jpg')
        out=self.root/'review'
        with patch.object(P,'ROOT',self.root):
            with self.assertRaisesRegex(ValueError,'source photo changed'):
                P.build({'faces':[self.entry()]},out)
        self.assertFalse(out.exists(),'no partial output from a failed batch preflight')

    def test_orientation_is_applied_before_crop(self):
        image=Image.new('RGB',(200,300))
        exif=Image.Exif();exif[274]=6
        path=self.root/'oriented.jpg';image.save(path,exif=exif)
        self.assertEqual(P.read_photo(path).size,(300,200))
        self.assertEqual(P.read_photo(path,[100,0,300,200]).size,(200,200))
        for crop in ([-1,0,200,200],[0,0,301,200],[0,0,200,201],[0,0,100,100]):
            with self.assertRaises(ValueError):P.read_photo(path,crop)

    def test_duplicate_ids_and_capacity_fail_before_output(self):
        for faces in ([self.entry()]*2,[{**self.entry(),'id':f'face_{i}'} for i in range(P.LIMIT+1)]):
            with self.assertRaises(ValueError):P.build({'faces':faces},self.root/'review')
        self.assertFalse((self.root/'review').exists())

    def test_only_calibrated_adult_faces(self):
        with patch.object(P,'ROOT',self.root):
            for change in ({'age':12},{'age':101},{'sex':'unknown'},{'id':'../../resident'}):
                with self.assertRaises(ValueError):P.validate_entry({**self.entry(),**change})

    def test_child_requires_its_own_texture_only_path(self):
        with patch.object(P,'ROOT',self.root):
            child={**self.entry(),'age':7,'population':'child','texture_only':True}
            P.validate_entry(child)
            for change in ({'texture_only':False},{'age':1},{'age':18},{'fitted':{'values':{'head_shape':.8}}}):
                with self.assertRaises(ValueError):P.validate_entry({**child,**change})

    def test_identical_atlases_share_a_file_and_remove_the_previous_copy(self):
        image=Image.new('RGB',(128,128),(90,70,50));shared={}
        crowd=P.save_texture(image,self.root,'faces_light.jpg',shared)
        (self.root/'page_00_face_light.jpg').write_bytes(b'previous build copy')
        review=P.save_texture(image,self.root,'page_00_face_light.jpg',shared)
        self.assertEqual(crowd,review)
        self.assertFalse((self.root/'page_00_face_light.jpg').exists())
        self.assertTrue((self.root/crowd['file']).exists())
        self.assertEqual(P.save_texture(image,self.root,'faces_light.jpg',shared),crowd)
        distinct=P.save_texture(Image.new('RGB',(128,128),(30,40,90)),self.root,'different.jpg',shared)
        self.assertNotEqual(distinct['file'],crowd['file'])
        self.assertTrue((self.root/distinct['file']).exists())

    def test_forehead_lighting_joins_without_losing_photo_detail(self):
        # A photograph lit differently from the surrounding skin: the old narrow
        # fade made its upper hull edge a visible horizontal forehead band.
        size = 240
        covered = np.zeros((size, size), dtype=bool)
        covered[48:224, 24:216] = True
        skin = np.broadcast_to(np.array([110, 76, 53], dtype=np.uint8), (size, size, 3)).copy()
        photo = np.broadcast_to(np.array([175, 130, 95], dtype=np.uint8), skin.shape).copy()
        y, x = np.indices((size, size))
        detail = np.where(((x + y) % 2)[100:164, 84:156, None], 20, -20)
        photo[100:164, 84:156] = photo[100:164, 84:156] + detail
        alpha = np.minimum(1, P.distance_transform_edt(covered) / 6)[..., None]
        former = np.uint8(photo * alpha + skin * (1 - alpha))
        joined = P.blend_face_photo(photo, skin, covered)
        old_edge = P.L.linear(former)[35:75, 120, 0]
        new_edge = P.L.linear(joined)[35:75, 120, 0]
        self.assertLess(np.abs(np.diff(new_edge)).max(), np.abs(np.diff(old_edge)).max() * .25)
        self.assertLess(np.abs(np.diff(new_edge, n=2)).max(), np.abs(np.diff(old_edge, n=2)).max() * .25)
        core = (slice(112, 152), slice(96, 144), 0)
        self.assertGreater(P.L.linear(joined)[core].std(), P.L.linear(photo)[core].std() * .95,
                           'smoothing the whole face would erase its photographic detail')

    def test_photo_blending_preserves_identical_skin_and_uncovered_skin(self):
        rng = np.random.default_rng(3769)
        skin = rng.integers(0, 256, (96, 96, 3), dtype=np.uint8)
        photo = np.full_like(skin, 180)
        empty = np.zeros(skin.shape[:2], dtype=bool)
        self.assertTrue(np.array_equal(P.blend_face_photo(photo, skin, empty), skin))
        covered = empty.copy(); covered[15:82, 15:82] = True
        self.assertTrue(np.array_equal(P.blend_face_photo(skin, skin, covered), skin))


if __name__=='__main__':
    unittest.main()
