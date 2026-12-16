import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FileDropzone } from './FileDropzone';

function fakeFile(name: string, size: number): File {
  const file = new File(['x'], name);
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

describe('FileDropzone', () => {
  afterEach(() => {
    cleanup();
  });

  it('sin archivo muestra la zona y avisa el archivo elegido', () => {
    const onSelect = vi.fn();
    render(<FileDropzone file={null} onSelect={onSelect} />);

    expect(screen.getByText('Arrastra aquí tu archivo')).toBeTruthy();
    const file = fakeFile('grado11.xlsx', 1024);
    fireEvent.change(screen.getByLabelText('Archivo de la carga'), { target: { files: [file] } });

    expect(onSelect).toHaveBeenCalledWith(file);
  });

  it('acepta un archivo soltado en la zona', () => {
    const onSelect = vi.fn();
    render(<FileDropzone file={null} onSelect={onSelect} />);
    const file = fakeFile('grado11.csv', 1024);

    fireEvent.drop(screen.getByText('Arrastra aquí tu archivo'), {
      dataTransfer: { files: [file] },
    });

    expect(onSelect).toHaveBeenCalledWith(file);
  });

  it('con error deja la zona, anuncia el mensaje y muestra el archivo', () => {
    render(
      <FileDropzone
        file={fakeFile('todos.xlsx', 7.4 * 1024 * 1024)}
        detail="7,4 MB · demasiado grande"
        error="El archivo pesa 7,4 MB y el máximo es 5 MB."
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByRole('alert').textContent).toContain('7,4 MB');
    expect(screen.getByText('Arrastra aquí tu archivo')).toBeTruthy();
    expect(screen.getByText('7,4 MB · demasiado grande')).toBeTruthy();
  });

  it('con un archivo bueno oculta la zona y deja cambiarlo', () => {
    render(
      <FileDropzone
        file={fakeFile('grado11.xlsx', 212 * 1024)}
        detail="212 KB · formato .xlsx válido"
        onSelect={vi.fn()}
      />,
    );

    expect(screen.queryByText('Arrastra aquí tu archivo')).toBeNull();
    expect(screen.getByRole('button', { name: 'Cambiar archivo' })).toBeTruthy();
  });
});
