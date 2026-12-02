export interface CodePreset {
  id: string;
  title: string;
  category: 'arreglo' | 'matriz';
  description: string;
  code: string;
}

export const CODE_PRESETS: CodePreset[] = [
  {
    id: 'arreglo-basico',
    title: 'Arreglo Básico',
    category: 'arreglo',
    description: 'Crear un arreglo, asignar valores y leer una posición',
    code: `public class Main {
    public static void main(String[] args) {
        // Declaramos un arreglo de 5 enteros
        int[] arreglo = new int[5];

        // Asignamos valores en posiciones específicas
        arreglo[0] = 10;
        arreglo[2] = 42;
        arreglo[4] = 99;

        // Leemos la posición 2 y la guardamos
        int valor = arreglo[2];
        System.out.println("El valor en arreglo[2] es: " + valor);
    }
}`,
  },
  {
    id: 'recorrido-for',
    title: 'Recorrido con For',
    category: 'arreglo',
    description: 'Recorrer un arreglo paso a paso y sumar sus elementos',
    code: `public class Main {
    public static void main(String[] args) {
        int[] notas = {85, 92, 78, 95, 88};
        int suma = 0;

        for (int i = 0; i < notas.length; i++) {
            suma += notas[i];
            System.out.println("Índice " + i + " -> nota: " + notas[i]);
        }

        double promedio = (double) suma / notas.length;
        System.out.println("Promedio final: " + promedio);
    }
}`,
  },
  {
    id: 'buscar-mayor',
    title: 'Buscar el Mayor',
    category: 'arreglo',
    description: 'Encontrar el número más grande dentro de un arreglo',
    code: `public class Main {
    public static void main(String[] args) {
        int[] numeros = {14, 67, 23, 89, 45, 12};
        int mayor = numeros[0];

        for (int i = 1; i < numeros.length; i++) {
            if (numeros[i] > mayor) {
                mayor = numeros[i];
            }
        }

        System.out.println("El número mayor es: " + mayor);
    }
}`,
  },
  {
    id: 'invertir-arreglo',
    title: 'Invertir Arreglo',
    category: 'arreglo',
    description: 'Intercambiar elementos usando dos índices (izq y der)',
    code: `public class Main {
    public static void main(String[] args) {
        int[] datos = {10, 20, 30, 40, 50};
        int izq = 0;
        int der = datos.length - 1;

        while (izq < der) {
            int temp = datos[izq];
            datos[izq] = datos[der];
            datos[der] = temp;
            izq++;
            der--;
        }

        System.out.println("Arreglo invertido correctamente");
    }
}`,
  },
  {
    id: 'matriz-llenar',
    title: 'Llenar Matriz 2D',
    category: 'matriz',
    description: 'Recorrer filas (i) y columnas (j) con ciclos anidados',
    code: `public class Main {
    public static void main(String[] args) {
        int[][] matriz = new int[3][4];

        for (int i = 0; i < matriz.length; i++) {
            for (int j = 0; j < matriz[i].length; j++) {
                matriz[i][j] = (i + 1) * (j + 1);
            }
        }

        System.out.println("Matriz de multiplicación completada");
    }
}`,
  },
  {
    id: 'matriz-diagonal',
    title: 'Diagonal Principal',
    category: 'matriz',
    description: 'Sumar los elementos de la diagonal de una matriz cuadrada',
    code: `public class Main {
    public static void main(String[] args) {
        int[][] tabla = {
            {5, 2, 8},
            {1, 9, 4},
            {7, 3, 6}
        };
        int sumaDiagonal = 0;

        for (int i = 0; i < tabla.length; i++) {
            sumaDiagonal += tabla[i][i];
            System.out.println("Elemento [" + i + "][" + i + "] = " + tabla[i][i]);
        }

        System.out.println("Suma diagonal: " + sumaDiagonal);
    }
}`,
  },
];
