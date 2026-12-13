// T-4176: a drone arc round a point (shoot kit). C, H0, SW, R0, R1, A0, A1, LH are replaced by the job.
const C = CC, sm = t => t * t * (3 - 2 * t), k = sm(u);
return { e: C[0], n: C[1], heading: H0 + SW * k, offset: { back: R0 + (R1 - R0) * k, side: 0, alt: A0 + (A1 - A0) * k }, look_h: LH };
