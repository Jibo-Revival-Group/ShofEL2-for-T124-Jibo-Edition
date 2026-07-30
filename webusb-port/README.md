# ShofEL2 T124 WebUSB Port

Browser-based implementation of the ShofEL2 exploit for NVIDIA Tegra T124 devices using the WebUSB API.

## Supported Devices

- Jetson TK1 (VID: 0x0955, PID: 0x7140)
- NVIDIA Shield Portable (VID: 0x0955, PID: 0x7f40)
- Jibo Robot (VID: 0x0955, PID: 0x7740)

## Features

- **Boot Payload**: Upload and execute custom payloads
- **Boot BCT**: Boot BCT without applying locks
- **Read Fuses**: Dump and display fuse configuration
- **Memory Dump**: Dump memory regions to file
- **Dump Stack**: Dump stack before smash
- **eMMC Status**: Display eMMC controller status and diagnostics
- **eMMC Read**: Read sectors from eMMC storage
- **eMMC Write**: Write sectors to eMMC storage
- **Read EXT_CSD**: Read eMMC EXT_CSD register (chip health/config)
- **eMMC Erase**: Erase sectors (forces reallocation of bad blocks)

## Requirements

- **Browser**: Chrome, Edge, or any Chromium-based browser with WebUSB support
- **Device**: T124 device in RCM mode
- **Files**: 
  - `intermezzo.bin` - The intermezzo payload
  - Payload files (depending on operation):
    - `mem_dumper_usb_server.bin` - For memory dump/fuse operations
    - `emmc_server.bin` - For eMMC operations
    - Custom payload `.bin` files

## Setup

1. Place the required binary files in the same directory as the exploit:
   - `intermezzo.bin`
   - `mem_dumper_usb_server.bin`
   - `emmc_server.bin`
   - Any custom payloads you want to use

2. Serve the files via a local web server (required for WebUSB):
   ```bash
   # Using Python 3
   python -m http.server 8000
   
   # Using Python 2
   python -m SimpleHTTPServer 8000
   
   # Using Node.js (http-server)
   npx http-server -p 8000
   ```

3. Open your browser to `http://localhost:8000`

## Usage

### 1. Connect Device

1. Put your T124 device into RCM mode
2. Click "Connect Device" in the web interface
3. Grant browser permission to access the USB device
4. The device will be detected and Chip ID will be displayed

### 2. Load Required Files

1. Click "Choose File" for Intermezzo Binary and select `intermezzo.bin`
2. Click "Choose File" for Payload Binary and select the appropriate payload for your operation

### 3. Select Operation

Click on one of the operation buttons:
- **Boot Payload**: For running custom payloads
- **Boot BCT**: For booting BCT without locks
- **Read Fuses**: To dump fuse configuration
- **Memory Dump**: To dump memory regions
- **Dump Stack**: To dump stack before smash
- **eMMC Status**: To check eMMC health
- **eMMC Read/Write**: For storage operations
- **Read EXT_CSD**: For chip configuration
- **eMMC Erase**: For bad block reallocation

### 4. Configure Operation

Fill in any required parameters (addresses, sector numbers, etc.) in the configuration section.

### 5. Execute

Click "Execute" to run the selected operation. Progress will be shown in the progress bar and activity log.

## Operation Details

### Boot Payload

Uploads and executes a custom payload binary. You can choose between Thumb mode (default) or ARM mode.

### Memory Dump

Dumps a specified memory region to a downloadable `.bin` file.

**Parameters:**
- Start Address (hex): Memory address to start dumping from
- Length (hex): Number of bytes to dump

### eMMC Read

Reads sectors from the eMMC storage and downloads as a `.bin` file.

**Parameters:**
- Start Sector (hex): Starting sector number
- Number of Sectors (hex): How many sectors to read

### eMMC Write

Writes data from a file to eMMC storage.

**Parameters:**
- Start Sector (hex): Starting sector number
- Data File: Binary file to write

### eMMC Erase

Erases a range of sectors, forcing the controller to reallocate bad blocks.

**Parameters:**
- Start Sector (hex): Starting sector number
- End Sector (hex): Ending sector number

## Security Notes

- WebUSB requires HTTPS or localhost to function
- The browser will ask for permission to access USB devices
- Some operations (especially eMMC write) can permanently modify your device
- Always backup important data before performing write operations

## Troubleshooting

### "WebUSB is not supported"

Use Chrome, Edge, or another Chromium-based browser. Firefox and Safari do not support WebUSB.

### "Device not found"

- Ensure the device is in RCM mode
- Check USB cable connection
- Try a different USB port
- Verify the device VID/PID matches supported devices

### "Failed to load payload"

- Ensure you've loaded the required binary files
- Check that the files are valid binary files
- Verify file sizes are within limits (max ~200KB for payloads)

### Operation fails

- Check the activity log for error messages
- Ensure the device is still connected
- Try disconnecting and reconnecting the device
- Put the device back into RCM mode and retry

## Technical Details

### WebUSB API

This implementation uses the WebUSB API to communicate with the T124 device directly from the browser, replacing the libusb-based USB communication in the original C implementation.

### RCM Protocol

The RCM (Recovery Mode) protocol is implemented in JavaScript, including:
- Building RCM command buffers with proper padding
- Intermezzo payload placement
- Stack smashing exploit
- Control and bulk transfers

### eMMC Protocol

eMMC operations are implemented using the same protocol as the original C implementation, with support for:
- Status queries and register dumps
- Sector read/write operations
- EXT_CSD register access
- Erase operations with reallocation

## File Structure

```
webusb-port/
├── index.html              # Main HTML interface
├── styles.css              # CSS styling
├── t124-constants.js       # T124 hardware constants
├── usb.js                  # WebUSB device wrapper
├── rcm.js                  # RCM protocol implementation
├── emmc.js                 # eMMC operations handler
├── app.js                  # Main application logic
└── README.md               # This file
```

## License

This is a port of the original ShofEL2 exploit. Refer to the original project for licensing information.

## Disclaimer

This software is provided for educational and research purposes only. Use responsibly and at your own risk. The authors are not responsible for any damage to your devices.
