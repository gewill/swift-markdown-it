// iOS 14 and macOS 11 are supported, and their WebKit lacks what the packages
// expect. This has to be imported first.
if (!Object.hasOwn) Object.hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
