/*
 * JS emulator library
 * 
 * Copyright (c) 2017 Fabrice Bellard
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL
 * THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 * THE SOFTWARE.
 */
mergeInto(LibraryManager.library, {
  console_write: function(opaque, buf, len)
  {
      guest_output(HEAPU8.subarray(buf, buf + len));
  },

  console_get_size: function(pw, ph)
  {
      var w, h, r;
      //r = term.getSize();
      r = [80, 30];
      HEAPU32[pw >> 2] = r[0];
      HEAPU32[ph >> 2] = r[1];
  },

  fs_export_file: function(filename, buf, buf_len)
  {
      var _filename = UTF8ToString(filename);
//        console.log("exporting " + _filename);
      var data = HEAPU8.subarray(buf, buf + buf_len);
      var file = new Blob([data], { type: "application/octet-stream" });
      var url = URL.createObjectURL(file);
      var a = document.createElement("a");
      a.href = url;
      a.setAttribute("download", _filename);
      a.innerHTML = "downloading";
      document.body.appendChild(a);
      /* click on the link and remove it */
      setTimeout(function() {
          a.click();
          document.body.removeChild(a);
      }, 50);
  },

  emscripten_async_wget3_data: function(url, request, user, password, post_data, post_data_len, arg, free, onload, onerror, onprogress) {
    var _url = UTF8ToString(url);
    var _request = UTF8ToString(request);
    
    //var handle = Browser.getNextWgetRequestHandle();
    var handle = req_handle++;

    if (!_url.startsWith("file:///")) {
      print_msg("invalid url: " +  _url);
      if (onerror) dynCall('viiii', onerror, [handle, arg, 404, "not found"]);
    }

    var path = _url.replace("file:///", "").split("?").shift();
    print_msg("loading " + path);
    set_timeout(() => {
      if (typeof embedded_files[path] !== "undefined") {
        var file_array = embedded_files[path];
        var buffer = _malloc(file_array.length);
        HEAPU8.set(file_array, buffer);
        if (onload) dynCall('viiii', onload, [handle, arg, buffer, file_array.length]);
        if (free) _free(buffer);
      }
      else {
        print_msg("no file:" + _url);
        if (onerror) dynCall('viiii', onerror, [handle, arg, 404, "not found"]);
      }
    }, 1);
    return handle;
  },

  fs_wget_update_downloading: function (flag) {
    //update_downloading(Boolean(flag));
  },
    
  fb_refresh: function() {}, // PDFLLM uses the virtio text console.

  net_recv_packet: function(bs, buf, buf_len) {
    if (net_state) {
      net_state.recv_packet(HEAPU8.subarray(buf, buf + buf_len));
    }
  },

  /* file buffer API */
  file_buffer_get_new_handle: function() {
    var h;
    if (typeof Browser.fbuf_table == "undefined") {
      Browser.fbuf_table = new Object();
      Browser.fbuf_next_handle = 1;
    }
    for(;;) {
      h = Browser.fbuf_next_handle;
      Browser.fbuf_next_handle++;
      if (Browser.fbuf_next_handle == 0x80000000)
          Browser.fbuf_next_handle = 1;
      if (typeof Browser.fbuf_table[h] == "undefined") {
//      console.log("new handle=" + h);
        return h;
      }
    }
  },
    
  file_buffer_init: function(bs) {
    var h;
    HEAPU32[bs >> 2] = 0;
    HEAPU32[(bs + 4) >> 2] = 0;
  },

  file_buffer_resize__deps: ['file_buffer_get_new_handle'],
  file_buffer_resize: function(bs, new_size) {
    var h, size, new_data, size1, i, data;
    h = HEAPU32[bs >> 2];
    size = HEAPU32[(bs + 4) >> 2];
    if (new_size == 0) {
      if (h != 0) {
        delete Browser.fbuf_table[h];
        h = 0;
      }
    } 
    else if (size == 0) {
      h = _file_buffer_get_new_handle();
      new_data = new Uint8Array(new_size);
      Browser.fbuf_table[h] = new_data;
    } 
    else if (size != new_size) {
      data = Browser.fbuf_table[h];
      new_data = new Uint8Array(new_size);
      if (new_size > size) {
          new_data.set(data, 0);
      } else {
          for(i = 0; i < new_size; i = (i + 1) | 0)
              new_data[i] = data[i];
      }
      Browser.fbuf_table[h] = new_data;
    }
    HEAPU32[bs >> 2] = h;
    HEAPU32[(bs + 4) >> 2] = new_size;
    return 0;
  },
  
  file_buffer_reset: function(bs) {
    _file_buffer_resize(bs, 0);
    _file_buffer_init(bs);
  },
    
  file_buffer_write: function(bs, offset, buf, size) {
    var h, data, i;
    h = HEAPU32[bs >> 2];
    if (h) {
      data = Browser.fbuf_table[h];
      for(i = 0; i < size; i = (i + 1) | 0) {
        data[offset + i] = HEAPU8[buf + i];
      }
    }
  },
    
  file_buffer_read: function(bs, offset, buf, size) {
    var h, data, i;
    h = HEAPU32[bs >> 2];
    if (h) {
      data = Browser.fbuf_table[h];
      for(i = 0; i < size; i = (i + 1) | 0) {
        HEAPU8[buf + i] = data[offset + i];
      }
    }
  },

  file_buffer_set: function(bs, offset, val, size) {
    var h, data, i;
    h = HEAPU32[bs >> 2];
    if (h) {
      data = Browser.fbuf_table[h];
      for(i = 0; i < size; i = (i + 1) | 0) {
        data[offset + i] = val;
      }
    }
  },
   
});
