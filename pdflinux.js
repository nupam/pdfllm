var Module = {};
var Browser = {};
var req_handle = 0;
var performance = { now: function () { return Date.now(); } };
var transcript = "";
var started = false;
var ready = false;
var dirty = false;
var callbacks = {};
var nextCallback = 0;

function set_timeout(callback, delay) {
  var id = ++nextCallback;
  callbacks[id] = callback;
  app.setTimeOut("run_callback(" + id + ")", delay);
}

function run_callback(id) {
  var callback = callbacks[id];
  delete callbacks[id];
  callback();
}

function print_msg(msg) {
  if (!started) globalThis.getField("status").value = msg;
}
Module.print = print_msg;
Module.printErr = function (msg) { globalThis.getField("status").value = msg; };

function guest_output(bytes) {
  for (var i = 0; i < bytes.length; i++) {
    var byte = bytes[i];
    if (byte === 30) {
      started = true;
      ready = false;
      transcript = "";
      globalThis.getField("status").value = "Stories260K is writing...";
    } else if (byte === 31) {
      ready = true;
      globalThis.getField("status").value = "Ready for a story starter";
    } else if (byte !== 13) {
      transcript += String.fromCharCode(byte);
    }
  }
  // Drop whole lines so the beginning of the window stays on a UTF-8 boundary.
  while (transcript.length > 4000 && transcript.indexOf("\n") >= 0)
    transcript = transcript.slice(transcript.indexOf("\n") + 1);
  dirty = true;
}

function send_prompt() {
  if (!ready) return;
  var field = globalThis.getField("prompt");
  var message = String(field.valueAsString || field.value || "").replace(/[\x00-\x1f\x7f]/g, " ").trim();
  if (!message) return;
  var bytes = unescape(encodeURIComponent(message));
  if (bytes.length > 80) {
    globalThis.getField("status").value = "Use up to 80 UTF-8 bytes per story starter";
    return;
  }
  ready = false;
  field.value = "";
  globalThis.getField("status").value = "Stories260K is writing...";
  for (var i = 0; i < bytes.length; i++) _console_queue_char(bytes.charCodeAt(i));
  _console_queue_char(10);
}

function machine_tick() {
  _virt_machine_run(machine);
  if (dirty) {
    // A virtio write may finish in the middle of a UTF-8 character.
    try {
      globalThis.getField("story").value = decodeURIComponent(escape(transcript));
      dirty = false;
    } catch (e) {}
  }
}

var machine;
function start_machine_interval(ptr) {
  machine = ptr;
  app.setInterval("machine_tick()", 1);
}

function start() {
  var cfg = embedded_files["vm_32.cfg"] ? "vm_32.cfg" : "vm_64.cfg";
  Module.ccall("vm_start", null,
    ["string", "number", "string", "string", "number", "number", "number"],
    ["file:///" + cfg, 128, "", null, 0, 0, 0]);
}
set_timeout(start, 100);
