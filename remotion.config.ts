import { Config } from '@remotion/cli/config';

// Deterministic Render Engine Configuration
Config.setChromiumOpenGlRenderer('angle');
Config.setPixelFormat('yuv420p');
Config.setCodec('h264');
Config.setConcurrency(4);
Config.setMaxTimelineTracks(20);
Config.setPublicDir('./public');

// Headless Chrome Flags for stability and memory management
Config.setChromiumMultiProcessOnLinux(true);
Config.setChromiumIgnoreCertificateErrors(true);
Config.setChromiumDisableWebSecurity(true);
Config.setChromiumHeadlessMode(true);

