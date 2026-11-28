'use client'

import { Clapperboard } from 'lucide-react'

import { BaseIconToken, type BaseIconTokenProps } from './icon-token'

type AnimationTokenProps = Omit<BaseIconTokenProps, 'icon'> & {
  icon?: BaseIconTokenProps['icon']
}

function AnimationToken({ icon: Icon = Clapperboard, ...props }: AnimationTokenProps) {
  return <BaseIconToken icon={Icon} {...props} />
}

export { AnimationToken, type AnimationTokenProps }
