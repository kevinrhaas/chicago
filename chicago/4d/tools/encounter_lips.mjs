#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// One game reply as a JSON string, newline, then mono WAV. No temporary files.
import fs from 'node:fs';
import { align, readWav } from './align_line.mjs';

const bytes = fs.readFileSync(0), split = bytes.indexOf(10);
const line = JSON.parse(bytes.subarray(0, split).toString());
const { pcm, rate } = readWav(bytes.subarray(split + 1));
const result = align(pcm, rate, line);
if (result.score >= -9.5 && result.timing) process.stdout.write(JSON.stringify(result.timing));
