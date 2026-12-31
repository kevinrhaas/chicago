// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4325 (People H40): what a step of a figure's build (HumanActor.buildSteps) may yield.
 *
 * H40 cut the build's longest steps into shorter ones: the height measure into slices of
 * skinned vertices (human-height.js boxSteps), the hair cards' room into slices of triangles
 * and card vertices (human-hair-room.js hairRoomSteps), and the skin and the eye fit apart
 * from the step each used to share. The work is the same (the height's less); only where the
 * build queue may end a turn moved.
 *
 * A step that stops part-way through a piece of work that a later step finishes yields SLICE;
 * any other step yields nothing. The build queue (humans.js takeSteps) ignores the value: it
 * times each step as it runs. A model that charges a build a fixed time for each piece of its
 * work (tools/test_tour_approach.mjs, tools/test_people_approach.mjs: a yielded number is the
 * share of a step's charge, nothing is a whole step) charges a slice nothing and the piece once,
 * at the step that finishes it, so cutting a step into slices does not make the modelled build
 * longer than the work it does.
 */
export const SLICE = 0;
