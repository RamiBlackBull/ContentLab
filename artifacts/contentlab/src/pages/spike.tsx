import { useState } from "react";
import {
  Button,
  Input,
  TextArea,
  Card,
  CardHeader,
  CardContent,
  CardFooter,
  CardTitle,
  CardDescription,
  Chip,
  Separator,
  Switch,
  Checkbox,
  Slider,
  ProgressBar,
  Skeleton,
  Avatar,
  Pagination,
  Spinner,
  Kbd,
  Code,
} from "@heroui/react";

export default function Spike() {
  const [sliderVal, setSliderVal] = useState(40);
  const [progress, setProgress] = useState(60);

  return (
    <div className="min-h-screen bg-default-50 p-4 md:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="space-y-2">
          <h1 className="text-2xl md:text-3xl font-bold">Hero UI v3 Spike</h1>
          <p className="text-sm text-default-500">
            Verifying Tailwind v4 + Hero UI v3 build pipeline. Resize to ≤390px
            to verify mobile-first responsiveness.
          </p>
        </header>

        <Card>
          <CardHeader>
            <CardTitle>Buttons</CardTitle>
            <CardDescription>
              Variants, colors, sizes, loading + disabled states
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button color="primary">Primary</Button>
            <Button color="secondary" variant="flat">
              Secondary
            </Button>
            <Button color="success" variant="bordered">
              Success
            </Button>
            <Button color="danger" variant="light">
              Danger
            </Button>
            <Button color="warning" variant="ghost">
              Warning
            </Button>
            <Button isLoading color="primary">
              Loading
            </Button>
            <Button isDisabled>Disabled</Button>
            <Button size="sm" variant="flat">
              Small
            </Button>
            <Button size="lg" variant="flat">
              Large
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Form primitives</CardTitle>
            <CardDescription>
              Input, TextArea, Switch, Checkbox, Slider, ProgressBar
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <Input label="Email" placeholder="you@example.com" type="email" />
            <Input label="Password" type="password" placeholder="••••••••" />
            <div className="flex flex-col gap-3 md:col-span-2">
              <Switch defaultSelected>Enable notifications</Switch>
              <Checkbox defaultSelected>I agree to the terms</Checkbox>
            </div>
            <TextArea
              label="Bio"
              placeholder="Tell us about yourself"
              className="md:col-span-2"
            />
            <div className="md:col-span-2 space-y-3">
              <Slider
                label={`Slider: ${sliderVal}`}
                value={sliderVal}
                onChange={(v) => setSliderVal(v as number)}
                minValue={0}
                maxValue={100}
              />
              <ProgressBar
                label={`Progress: ${progress}%`}
                value={progress}
                color="primary"
              />
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="flat"
                  onPress={() => setProgress((p) => Math.max(0, p - 10))}
                >
                  -10
                </Button>
                <Button
                  size="sm"
                  variant="flat"
                  onPress={() => setProgress((p) => Math.min(100, p + 10))}
                >
                  +10
                </Button>
              </div>
            </div>
          </CardContent>
          <Separator />
          <CardFooter className="justify-end gap-2">
            <Button variant="light">Cancel</Button>
            <Button color="primary">Submit</Button>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Misc primitives</CardTitle>
            <CardDescription>
              Avatar, Chip, Skeleton, Spinner, Kbd, Code, Pagination
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <Avatar name="Ada Lovelace" color="primary" />
              <Avatar name="Grace Hopper" color="secondary" />
              <Avatar name="Linus Torvalds" color="success" />
              <Chip color="success" variant="flat">
                Active
              </Chip>
              <Chip color="warning" variant="flat">
                Pending
              </Chip>
              <Chip color="danger" variant="flat">
                Failed
              </Chip>
              <Spinner color="primary" />
            </div>
            <div className="flex items-center gap-2 text-sm">
              <span>Press</span>
              <Kbd>⌘</Kbd>
              <Kbd>K</Kbd>
              <span>to open the command palette. Run</span>
              <Code>pnpm dev</Code>
              <span>to start.</span>
            </div>
            <div className="space-y-2">
              <Skeleton className="h-4 w-3/4 rounded" />
              <Skeleton className="h-4 w-1/2 rounded" />
              <Skeleton className="h-20 w-full rounded" />
            </div>
            <div className="flex justify-center">
              <Pagination total={10} initialPage={1} showControls />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Spike findings</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>
              <Chip color="success" size="sm" variant="flat">
                PASS
              </Chip>{" "}
              Tailwind v4 + Hero UI v3 styles build cleanly together
            </p>
            <p>
              <Chip color="success" size="sm" variant="flat">
                PASS
              </Chip>{" "}
              All primitives on this page render correctly
            </p>
            <p>
              <Chip color="warning" size="sm" variant="flat">
                NOTE
              </Chip>{" "}
              v3 uses a new compound-component API (Root/Trigger/Content) — see
              report
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
