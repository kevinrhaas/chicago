# Close motion in Chicago 4D

These controlled WebGL comparisons use the same rig, light, view and input on each side. The baseline is dev at `51c15618628bf939bf5a39357e68d0ff32bc486d`. The captions identify the replay speed and held frames. All three comparisons are silent. No audio, historical data, exported figures or quality thresholds changed.

## T-4872 · Fitted skirt contact

On Frances Glessner's 1904 walking skirt, rounding a thigh's direction to the nearest ray could abruptly change contact depth. Interpolate clearance between rays and check contact inside the existing pendulum steps. A held redraw uses the swing shown on screen, leaving the damped angles for the next timed step. The extra contact checks apply only to the fitted cut. A long frame can require up to 11 extra contact samples. The panels still solve once each frame.

The camera follows the model as its root accelerates at 1 m/s² with the legs held still. The 34 paired poses alternate short and long intervals after two initial ticks. From 341.7 to 350 ms, the mean front hem movement at LOD1 fell from 10.42 to 0.07 mm. The visible edge moved 19 pixels before and zero after in the sampled rows of this close-up. Across the full 258–517 ms test window, worst one-tick movement fell from 10.42 to 0.59 mm. The maximum difference from a steady 120 Hz simulation fell from 7.87 to 0.0063 mm.

The first held redraw previously moved the hem by up to 10.49 mm in the contact probe. Replaying the same pause now gives no measurable shift. The additional pause test covers 720 paired steps at LOD0–2, with 1,440 paused redraws. Three other garments kept their original swing and state in 2,880 control samples.

## T-4873 · Brief lip contact

When speech spans a P, B or M between two open frames, the driver shows the missing closure for one sample. It uses the listener's clock after output latency and checks the jaw after adjusting for silence. It leaves long gaps and changes of clip alone. No playback speed or sound changes.

Across 644 lines from seven shipped machine-aligned timing sets, each sweep contained 5,420 closure groups. A miss means that both samples bracketing the start had jaw angles over 0.5°. This is a test of the animation against existing timings. It does not validate the alignment against a recording.

| Frame timing | Missed before | Missed after |
| --- | ---: | ---: |
| 15 Hz | 125 | 0 |
| 20 Hz | 23 | 0 |
| 24 Hz | 2 | 0 |
| Uneven 16–65 ms | 35 | 0 |
| 30, 60 and 120 Hz | 0 | 0 |

The 2,092,423 samples at 30, 60 and 120 Hz retained identical poses. In the 46-frame WebGL study, Mary Reynolds's model demonstrates a line from tales-1904. At 16.733 s the M closes the jaw from 8.80° to 0°. All other frames matched byte for byte. A separate 257,600-frame test includes seeks, pauses, stalls, fades and untimed speech.

## T-4874 · Hair settling after a stop

A sharp speed change used to push loose hair for a single frame. Carry the remaining impulse into the following short frames, or spend only part of a long frame on the impulse. Transfer it with a change of detail and clear it on a teleport. The wind and the motion limits are unchanged.

Otis Bardwell's 1835 model moves at 1.2 m/s for a second and stops in still air. At 100 ms the tracked tip still trailed by 0.611 mm at 120 Hz before the change. It now trails by 0.209 mm, matching the 30 Hz reference. The graph shows the signed longitudinal tip offset before skinning. The readout shows its magnitude. The 43 WebGL pairs use a fixed head and a close view of the neck. Independent checks covered 120,000 mixed updates including pauses, detail changes and teleports.

## Limits

These are isolated playback tests. They do not measure physical device frame times, validate the Mac hairline or replace the separate gaze, mounted and device reviews. The mouth, skirt and hair comparisons kept their respective draw and triangle counts unchanged.

[Matched captures, test reports and replay scripts](https://github.com/kevinrhaas/chicago-evidence/tree/ba0d9790d0850647bbf1e7ad6318fc77b1ff30c5/evidence/close-motion-4872-2027-01-01)
