/*
 * Tone-scoring checks. Plain Node, no test runner.
 * Loads the browser scripts with the two globals they touch at load time.
 */
var fs = require("fs");
var vm = require("vm");
var path = require("path");

global.AudioContext = function () { this.sampleRate = 44100; };
global.sessionStorage = {};

function load(file) {
	var code = fs.readFileSync(path.join(__dirname, "..", file), "utf8");
	vm.runInThisContext(code, { filename: file });
}

load("audioProcessing.js");
load("toneprot.js");

function flatTier(hz, n) {
	var tier = new Tier();
	for (var i = 0; i < n; i++) {
		tier.pushItem({ x: i * dx, value: hz });
	}
	return tier;
}

function cost(a, b) {
	return toDTW(a, b).distance;
}

function check(name, ok, detail) {
	if (ok) {
		console.log("ok  " + name);
		return;
	}
	console.error("FAIL " + name + ": " + detail);
	process.exitCode = 1;
}

// A 20 Hz miss low in the range is a wider musical interval than the same
// 20 Hz miss an octave higher, so it has to cost more. Squared Hz treats them
// as equal.
var low = cost(flatTier(100, 20), flatTier(120, 20));
var high = cost(flatTier(200, 20), flatTier(220, 20));
check(
	"semitone distance",
	low > high,
	"a 20 Hz miss at 100 Hz should cost more than a 20 Hz miss at 200 Hz, got " + low + " and " + high
);

// One unvoiced frame in an otherwise matched contour is a tracker glitch.
// It has to cost less than the whole contour sitting 2 semitones off.
var clean = flatTier(200, 20);
var glitch = flatTier(200, 20);
glitch.values[10] = 0;
var shifted = flatTier(200 * Math.pow(2, 2 / 12), 20);
var glitchCost = cost(clean, glitch);
var shiftedCost = cost(clean, shifted);
check(
	"voicing glitch",
	glitchCost < shiftedCost,
	"one unvoiced frame should cost less than a 2 semitone shift, got " + glitchCost + " and " + shiftedCost
);

// A narrow recording (template built at toneRange 2) should match the narrow
// reference better than the full-octave one. Callers pass rec/model, so
// dtwTones has to invert that before it builds the template.
var narrow = word2scaledTones("ma4", 200, 2, 1);
var matched = dtwTones(narrow, "ma4", 200, 0.5, 1, 0);
var full = dtwTones(narrow, "ma4", 200, 1, 1, 0);
check(
	"scaled range",
	matched < full,
	"a narrow contour should score better against toneRange 0.5 than against 1, got " + matched + " and " + full
);

// pa4 has an unvoiced closure. A fast recording should score better against
// the fast template than against one stretched 4x.
var fast = word2scaledTones("pa4", 200, 1, 0.5);
var atFast = dtwTones(fast, "pa4", 200, 1, 0.5, 0);
var atSlow = dtwTones(fast, "pa4", 200, 1, 2, 0);
check(
	"scaled speed",
	atFast < atSlow,
	"a fast pa4 should score better against speed 0.5 than against speed 2, got " + atFast + " and " + atSlow
);

if (process.exitCode) process.exit(process.exitCode);
