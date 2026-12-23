export const SUPPORTED_LANGUAGES = ['javascript', 'python', 'java', 'cpp'];

export const STARTER_CODE = {
  javascript: `// JavaScript (Node.js) Interview Workspace
function solve(input) {
  // Write your solution here
  return input;
}

console.log(solve("Hello, CodeSync!"));
`,
  python: `# Python 3 Interview Workspace
def solve(data):
    # Write your solution here
    return data

if __name__ == "__main__":
    print(solve("Hello, CodeSync!"))
`,
  java: `// Java Interview Workspace
public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, CodeSync!");
    }
}
`,
  cpp: `// C++ Interview Workspace
#include <iostream>
using namespace std;

int main() {
    cout << "Hello, CodeSync!" << endl;
    return 0;
}
`,
};

export function isSupportedLanguage(language) {
  return SUPPORTED_LANGUAGES.includes(language);
}

export function getStarterCode(language) {
  return STARTER_CODE[language] || STARTER_CODE.javascript;
}
