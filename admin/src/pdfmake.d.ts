declare module 'pdfmake/build/pdfmake' {
  interface PdfMakeInstance {
    addVirtualFileSystem(vfs: Record<string, string>): void;
    createPdf(definition: Record<string, unknown>): {
      download(filename?: string): void;
      getBlob(callback: (blob: Blob) => void): void;
    };
  }
  const pdfMake: PdfMakeInstance;
  export default pdfMake;
}

declare module 'pdfmake/build/vfs_fonts' {
  const vfs: Record<string, string>;
  export default vfs;
}
